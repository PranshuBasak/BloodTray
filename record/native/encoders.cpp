// The encoders of the graphics card and of Windows. NVENC and Media Foundation from QUANT, see capture.h.
#include "mf.h"

#include <mferror.h>
#include <codecapi.h>
#include <strmif.h>

#include <algorithm>
#include <cstring>

#include "nvEncodeAPI.h"

namespace bloodtray_record {
namespace {

void enc(NVENCSTATUS status) { if (status != NV_ENC_SUCCESS) throw -1000-static_cast<int>(status); }

struct Nvenc : Encoder {
    HMODULE dll = nullptr;
    NV_ENCODE_API_FUNCTION_LIST api{};
    void* session = nullptr;
    NV_ENC_OUTPUT_PTR output = nullptr;
    std::vector<std::pair<ID3D11Texture2D*, NV_ENC_REGISTERED_PTR>> registered;
    unsigned width, height, index = 0;
    // Full colour: NVENC converts RGB input to 4:4:4, so thin coloured text keeps its edges.
    bool full;
    // Delegate so a failed capabilities check or initialization also runs
    // the destructor before trying the fallback encoder.
    Nvenc(unsigned w, unsigned h, bool full) : width(w), height(h), full(full) {}
    Nvenc(ID3D11Device* device, unsigned w, unsigned h, unsigned fps, unsigned mbps, bool hevc, int speed, bool full)
        : Nvenc(w, h, full) {
        dll = LoadLibraryExW(L"nvEncodeAPI64.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
        if (!dll) throw -4;
        using Create = NVENCSTATUS(NVENCAPI*)(NV_ENCODE_API_FUNCTION_LIST*);
        auto create = reinterpret_cast<Create>(GetProcAddress(dll, "NvEncodeAPICreateInstance"));
        if (!create) throw -5;
        api.version = NV_ENCODE_API_FUNCTION_LIST_VER; enc(create(&api));
        NV_ENC_OPEN_ENCODE_SESSION_EX_PARAMS open{};
        open.version = NV_ENC_OPEN_ENCODE_SESSION_EX_PARAMS_VER;
        open.apiVersion = NVENCAPI_VERSION; open.device = device; open.deviceType = NV_ENC_DEVICE_TYPE_DIRECTX;
        enc(api.nvEncOpenEncodeSessionEx(&open, &session));
        const GUID codec = hevc ? NV_ENC_CODEC_HEVC_GUID : NV_ENC_CODEC_H264_GUID;
        if (full) {
            NV_ENC_CAPS_PARAM caps{}; caps.version = NV_ENC_CAPS_PARAM_VER;
            caps.capsToQuery = NV_ENC_CAPS_SUPPORT_YUV444_ENCODE;
            int yes = 0;
            enc(api.nvEncGetEncodeCaps(session, codec, &caps, &yes));
            if (!yes) throw -9;
        }
        // Measured on a GTX 1660 SUPER with 1080p60 gameplay at 12 Mb/s, load of
        // the video encoder: P3 13.6 %, P1 9.4 %, P1 light 7.6 %, P6 28 %. P1 loses
        // 0.002 SSIM against P3, the light profile 0.013.
        // Keep 4:4:4 off P6 as it already needs RGB conversion.
        const bool quality = speed == 2 && !full;
        const bool light = speed == 0 && !full;
        const GUID preset = speed < 2 ? NV_ENC_PRESET_P1_GUID : quality ? NV_ENC_PRESET_P6_GUID : NV_ENC_PRESET_P3_GUID;
        const auto tuning = quality ? NV_ENC_TUNING_INFO_HIGH_QUALITY : NV_ENC_TUNING_INFO_LOW_LATENCY;
        NV_ENC_PRESET_CONFIG config{}; config.version = NV_ENC_PRESET_CONFIG_VER;
        config.presetCfg.version = NV_ENC_CONFIG_VER;
        enc(api.nvEncGetEncodePresetConfigEx(session, codec, preset, tuning, &config));
        auto& cfg = config.presetCfg;
        cfg.gopLength = NVENC_INFINITE_GOPLENGTH; cfg.frameIntervalP = 1;
        cfg.rcParams.rateControlMode = NV_ENC_PARAMS_RC_VBR;
        cfg.rcParams.averageBitRate = mbps * 1000000;
        cfg.rcParams.maxBitRate = std::min(mbps * 2, 200u) * 1000000;
        cfg.rcParams.enableLookahead = 0; cfg.rcParams.zeroReorderDelay = 1;
        cfg.rcParams.multiPass = NV_ENC_MULTI_PASS_DISABLED;
        cfg.rcParams.enableTemporalAQ = 0;
        cfg.rcParams.enableAQ = 0; cfg.rcParams.aqStrength = 0;
        // The video processor writes BT.709 limited range. Say so in the stream.
        auto vui = [](auto& v) {
            v.videoSignalTypePresentFlag = 1; v.videoFormat = NV_ENC_VUI_VIDEO_FORMAT_UNSPECIFIED;
            v.videoFullRangeFlag = 0; v.colourDescriptionPresentFlag = 1;
            v.colourPrimaries = NV_ENC_VUI_COLOR_PRIMARIES_BT709;
            v.transferCharacteristics = NV_ENC_VUI_TRANSFER_CHARACTERISTIC_BT709;
            v.colourMatrix = NV_ENC_VUI_MATRIX_COEFFS_BT709;
        };
        if (hevc) {
            cfg.encodeCodecConfig.hevcConfig.repeatSPSPPS = 1;
            cfg.encodeCodecConfig.hevcConfig.idrPeriod = NVENC_INFINITE_GOPLENGTH;
            vui(cfg.encodeCodecConfig.hevcConfig.hevcVUIParameters);
            if (full) { cfg.encodeCodecConfig.hevcConfig.chromaFormatIDC = 3; cfg.profileGUID = NV_ENC_HEVC_PROFILE_FREXT_GUID; }
        } else {
            cfg.encodeCodecConfig.h264Config.repeatSPSPPS = 1;
            cfg.encodeCodecConfig.h264Config.idrPeriod = NVENC_INFINITE_GOPLENGTH;
            if (light) {
                cfg.encodeCodecConfig.h264Config.adaptiveTransformMode = NV_ENC_H264_ADAPTIVE_TRANSFORM_DISABLE;
                cfg.encodeCodecConfig.h264Config.entropyCodingMode = NV_ENC_H264_ENTROPY_CODING_MODE_CAVLC;
                cfg.encodeCodecConfig.h264Config.maxNumRefFrames = 1;
            }
            vui(cfg.encodeCodecConfig.h264Config.h264VUIParameters);
            if (full) { cfg.encodeCodecConfig.h264Config.chromaFormatIDC = 3; cfg.profileGUID = NV_ENC_H264_PROFILE_HIGH_444_GUID; }
        }
        NV_ENC_INITIALIZE_PARAMS init{}; init.version = NV_ENC_INITIALIZE_PARAMS_VER;
        init.encodeGUID = codec; init.presetGUID = preset; init.tuningInfo = tuning;
        init.darWidth = init.encodeWidth = w; init.darHeight = init.encodeHeight = h;
        init.frameRateNum = fps; init.frameRateDen = 1; init.enablePTD = 1; init.encodeConfig = &cfg;
        enc(api.nvEncInitializeEncoder(session, &init));
        NV_ENC_CREATE_BITSTREAM_BUFFER bs{}; bs.version = NV_ENC_CREATE_BITSTREAM_BUFFER_VER;
        enc(api.nvEncCreateBitstreamBuffer(session, &bs)); output = bs.bitstreamBuffer;
    }
    ~Nvenc() {
        if (session) {
            for (auto& r : registered) api.nvEncUnregisterResource(session, r.second);
            if (output) api.nvEncDestroyBitstreamBuffer(session, output);
            api.nvEncDestroyEncoder(session);
        }
        if (dll) FreeLibrary(dll);
    }
    NV_ENC_REGISTERED_PTR resource(ID3D11Texture2D* texture) {
        for (auto& r : registered) if (r.first == texture) return r.second;
        NV_ENC_REGISTER_RESOURCE reg{}; reg.version = NV_ENC_REGISTER_RESOURCE_VER;
        reg.resourceType = NV_ENC_INPUT_RESOURCE_TYPE_DIRECTX; reg.width = width; reg.height = height;
        reg.resourceToRegister = texture; reg.bufferFormat = full ? NV_ENC_BUFFER_FORMAT_ARGB : NV_ENC_BUFFER_FORMAT_NV12; reg.bufferUsage = NV_ENC_INPUT_IMAGE;
        enc(api.nvEncRegisterResource(session, &reg));
        registered.push_back({texture, reg.registeredResource});
        return reg.registeredResource;
    }
    void encode(ID3D11Texture2D* frame, long long ts, bool key, std::deque<Packet>& out) override {
        NV_ENC_MAP_INPUT_RESOURCE map{}; map.version = NV_ENC_MAP_INPUT_RESOURCE_VER;
        map.registeredResource = resource(frame); enc(api.nvEncMapInputResource(session, &map));
        NV_ENC_PIC_PARAMS pic{}; pic.version = NV_ENC_PIC_PARAMS_VER;
        pic.inputWidth = width; pic.inputHeight = height; pic.frameIdx = index++; pic.inputTimeStamp = ts;
        pic.inputBuffer = map.mappedResource; pic.bufferFmt = map.mappedBufferFmt;
        pic.outputBitstream = output; pic.pictureStruct = NV_ENC_PIC_STRUCT_FRAME;
        if (key) pic.encodePicFlags = NV_ENC_PIC_FLAG_FORCEIDR | NV_ENC_PIC_FLAG_OUTPUT_SPSPPS;
        NV_ENC_LOCK_BITSTREAM lock{}; lock.version = NV_ENC_LOCK_BITSTREAM_VER; lock.outputBitstream = output;
        auto status = api.nvEncEncodePicture(session, &pic);
        if (status == NV_ENC_SUCCESS) status = api.nvEncLockBitstream(session, &lock);
        if (status == NV_ENC_SUCCESS) {
            const auto ptr = static_cast<unsigned char*>(lock.bitstreamBufferPtr);
            try {
                Packet p; p.bytes.assign(ptr, ptr + lock.bitstreamSizeInBytes); p.ts = ts; p.key = key;
                out.push_back(std::move(p));
            } catch (...) {
                api.nvEncUnlockBitstream(session, output); api.nvEncUnmapInputResource(session, map.mappedResource); throw;
            }
            status = api.nvEncUnlockBitstream(session, output);
        }
        enc(api.nvEncUnmapInputResource(session, map.mappedResource)); enc(status);
    }
};

// Any Media Foundation H.264 encoder: the GPU vendor's hardware MFT (AMD,
// Intel or NVIDIA) or the Windows software encoder.
struct MfEncoder : Encoder {
    ComPtr<IMFTransform> mft;
    ComPtr<IMFMediaEventGenerator> events;
    ComPtr<ICodecAPI> api;
    ComPtr<IMFDXGIDeviceManager> manager;
    Readback back;
    std::vector<unsigned char> header;
    DWORD input = 0, output = 0, size = 0;
    bool async = false, d3d = false, provides = false;
    int demand = 0;
    unsigned width, height, fps;
    MfEncoder(ID3D11Device* device, LUID luid, bool hardware, unsigned w, unsigned h, unsigned rate, unsigned mbps, int speed)
        : width(w), height(h), fps(rate) {
        MFT_REGISTER_TYPE_INFO type{MFMediaType_Video, MFVideoFormat_H264};
        IMFActivate** list = nullptr; UINT32 count = 0;
        if (hardware) {
            ComPtr<IMFAttributes> filter; check(MFCreateAttributes(&filter, 1));
            check(filter->SetBlob(MFT_ENUM_ADAPTER_LUID, reinterpret_cast<UINT8*>(&luid), sizeof(luid)));
            check(MFTEnum2(MFT_CATEGORY_VIDEO_ENCODER, MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_SORTANDFILTER,
                nullptr, &type, filter.Get(), &list, &count));
        } else {
            check(MFTEnumEx(MFT_CATEGORY_VIDEO_ENCODER, MFT_ENUM_FLAG_SYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER,
                nullptr, &type, &list, &count));
        }
        HRESULT hr = count ? list[0]->ActivateObject(IID_PPV_ARGS(&mft)) : MF_E_TOPO_CODEC_NOT_FOUND;
        for (UINT32 i = 0; i < count; i++) list[i]->Release();
        CoTaskMemFree(list);
        check(hr);
        ComPtr<IMFAttributes> attrs;
        if (SUCCEEDED(mft->GetAttributes(&attrs)) && attrs) {
            UINT32 v = 0;
            if (SUCCEEDED(attrs->GetUINT32(MF_TRANSFORM_ASYNC, &v)) && v) {
                async = true;
                check(attrs->SetUINT32(MF_TRANSFORM_ASYNC_UNLOCK, TRUE));
                check(mft.As(&events));
            }
            v = 0;
            d3d = SUCCEEDED(attrs->GetUINT32(MF_SA_D3D11_AWARE, &v)) && v;
            attrs->SetUINT32(MF_LOW_LATENCY, TRUE);
        }
        if (d3d) {
            UINT token = 0;
            check(MFCreateDXGIDeviceManager(&token, &manager));
            check(manager->ResetDevice(device, token));
            if (FAILED(mft->ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, reinterpret_cast<ULONG_PTR>(manager.Get())))) {
                d3d = false; manager.Reset();
            }
        }
        if (mft->GetStreamIDs(1, &input, 1, &output) == E_NOTIMPL) input = output = 0;
        if (SUCCEEDED(mft.As(&api))) {
            auto set = [&](const GUID& key, VARTYPE vt, ULONG value) {
                VARIANT v{}; v.vt = vt;
                if (vt == VT_BOOL) v.boolVal = value ? VARIANT_TRUE : VARIANT_FALSE; else v.ulVal = value;
                api->SetValue(&key, &v);
            };
            set(CODECAPI_AVEncCommonRateControlMode, VT_UI4, eAVEncCommonRateControlMode_UnconstrainedVBR);
            set(CODECAPI_AVEncCommonMeanBitRate, VT_UI4, mbps * 1000000);
            set(CODECAPI_AVLowLatencyMode, VT_BOOL, 1);
            set(CODECAPI_AVEncMPVDefaultBPictureCount, VT_UI4, 0);
            set(CODECAPI_AVEncMPVGOPSize, VT_UI4, rate);
            set(CODECAPI_AVEncCommonQualityVsSpeed, VT_UI4, speed == 0 ? 0 : speed == 2 ? 100 : 50);
        }
        auto video = [&](const GUID& subtype) {
            ComPtr<IMFMediaType> t; check(MFCreateMediaType(&t));
            check(t->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video));
            check(t->SetGUID(MF_MT_SUBTYPE, subtype));
            check(MFSetAttributeSize(t.Get(), MF_MT_FRAME_SIZE, w, h));
            check(MFSetAttributeRatio(t.Get(), MF_MT_FRAME_RATE, rate, 1));
            check(MFSetAttributeRatio(t.Get(), MF_MT_PIXEL_ASPECT_RATIO, 1, 1));
            check(t->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive));
            t->SetUINT32(MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709);
            t->SetUINT32(MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709);
            t->SetUINT32(MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709);
            t->SetUINT32(MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235);
            return t;
        };
        auto out = video(MFVideoFormat_H264);
        check(out->SetUINT32(MF_MT_AVG_BITRATE, mbps * 1000000));
        check(out->SetUINT32(MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_High));
        if (FAILED(mft->SetOutputType(output, out.Get(), 0))) {
            check(out->SetUINT32(MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_Main));
            check(mft->SetOutputType(output, out.Get(), 0));
        }
        check(mft->SetInputType(input, video(MFVideoFormat_NV12).Get(), 0));
        info();
        check(mft->ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0));
        check(mft->ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0));
    }
    ~MfEncoder() {
        if (mft) {
            // AMD's encoder can wait forever in END_STREAMING while a frame is still inside.
            // Drop that frame, Shutdown below ends the stream.
            if (events) mft->ProcessMessage(MFT_MESSAGE_COMMAND_FLUSH, 0);
            else {
                mft->ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0);
                mft->ProcessMessage(MFT_MESSAGE_NOTIFY_END_STREAMING, 0);
            }
            if (d3d) mft->ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, 0);
            if (events) {
                ComPtr<IMFShutdown> stop;
                if (SUCCEEDED(mft.As(&stop))) stop->Shutdown();
            }
        }
    }
    void info() {
        MFT_OUTPUT_STREAM_INFO s{};
        check(mft->GetOutputStreamInfo(output, &s));
        provides = (s.dwFlags & (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES)) != 0;
        size = std::max<DWORD>(s.cbSize, width * height * 3 / 2);
        ComPtr<IMFMediaType> t; UINT32 n = 0;
        if (SUCCEEDED(mft->GetOutputCurrentType(output, &t)) && SUCCEEDED(t->GetBlobSize(MF_MT_MPEG_SEQUENCE_HEADER, &n)) && n) {
            header.resize(n);
            if (FAILED(t->GetBlob(MF_MT_MPEG_SEQUENCE_HEADER, header.data(), n, nullptr))) header.clear();
        }
    }
    static bool parameters(const std::vector<unsigned char>& b) {
        for (size_t i = 0; i + 3 < b.size(); i++)
            if (b[i] == 0 && b[i + 1] == 0 && b[i + 2] == 1 && (b[i + 3] & 31) == 7) return true;
        return false;
    }
    bool collect(std::deque<Packet>& out) {
        MFT_OUTPUT_DATA_BUFFER data{}; data.dwStreamID = output;
        ComPtr<IMFSample> own;
        if (!provides) {
            ComPtr<IMFMediaBuffer> buffer;
            check(MFCreateSample(&own)); check(MFCreateMemoryBuffer(size, &buffer)); check(own->AddBuffer(buffer.Get()));
            data.pSample = own.Get();
        }
        DWORD status = 0;
        HRESULT hr = mft->ProcessOutput(0, 1, &data, &status);
        if (data.pEvents) data.pEvents->Release();
        ComPtr<IMFSample> sample;
        if (provides) sample.Attach(data.pSample); else sample = own;
        if (hr == MF_E_TRANSFORM_NEED_MORE_INPUT) return false;
        if (hr == MF_E_TRANSFORM_STREAM_CHANGE) {
            ComPtr<IMFMediaType> t;
            check(mft->GetOutputAvailableType(output, 0, &t));
            check(mft->SetOutputType(output, t.Get(), 0));
            info();
            return true;
        }
        check(hr);
        ComPtr<IMFMediaBuffer> buffer; check(sample->ConvertToContiguousBuffer(&buffer));
        BYTE* ptr = nullptr; DWORD len = 0;
        check(buffer->Lock(&ptr, nullptr, &len));
        Packet p; p.bytes.assign(ptr, ptr + len);
        buffer->Unlock();
        sample->GetSampleTime(&p.ts);
        UINT32 clean = 0;
        p.key = SUCCEEDED(sample->GetUINT32(MFSampleExtension_CleanPoint, &clean)) && clean;
        if (header.empty()) info();
        if (p.key && !parameters(p.bytes)) p.bytes.insert(p.bytes.begin(), header.begin(), header.end());
        if (!p.bytes.empty()) out.push_back(std::move(p));
        return true;
    }
    void pump(bool wait, std::deque<Packet>& out) {
        const ULONGLONG start = GetTickCount64();
        for (;;) {
            ComPtr<IMFMediaEvent> e;
            HRESULT hr = events->GetEvent(MF_EVENT_FLAG_NO_WAIT, &e);
            if (hr == MF_E_NO_EVENTS_AVAILABLE) {
                if (!wait) return;
                // A driver that restarts, as when a game takes the screen, never answers.
                // Waiting without a limit would freeze the capture. A new one starts instead.
                if (GetTickCount64() - start > 3000) throw static_cast<int>(DXGI_ERROR_DEVICE_REMOVED);
                Sleep(1);
                continue;
            }
            check(hr);
            MediaEventType type = MEUnknown; check(e->GetType(&type));
            if (type == METransformNeedInput) {
                demand++;
                if (wait) return;
            } else if (type == METransformHaveOutput) {
                collect(out);
            }
        }
    }
    void poll(std::deque<Packet>& out) override { if (async) pump(false, out); }
    void encode(ID3D11Texture2D* frame, long long ts, bool key, std::deque<Packet>& out) override {
        ComPtr<IMFSample> sample; check(MFCreateSample(&sample));
        ComPtr<IMFMediaBuffer> buffer;
        if (d3d) {
            check(MFCreateDXGISurfaceBuffer(__uuidof(ID3D11Texture2D), frame, 0, FALSE, &buffer));
            ComPtr<IMF2DBuffer> plane; DWORD len = 0;
            if (SUCCEEDED(buffer.As(&plane)) && SUCCEEDED(plane->GetContiguousLength(&len))) buffer->SetCurrentLength(len);
        } else {
            const DWORD bytes = width * height * 3 / 2;
            check(MFCreateMemoryBuffer(bytes, &buffer));
            BYTE* dst = nullptr;
            check(buffer->Lock(&dst, nullptr, nullptr));
            try { back.read(frame, width, height, dst); } catch (...) { buffer->Unlock(); throw; }
            buffer->Unlock();
            buffer->SetCurrentLength(bytes);
        }
        check(sample->AddBuffer(buffer.Get()));
        check(sample->SetSampleTime(ts));
        check(sample->SetSampleDuration(10000000LL / fps));
        if (key && api) {
            VARIANT v{}; v.vt = VT_UI4; v.ulVal = 1;
            api->SetValue(&CODECAPI_AVEncVideoForceKeyFrame, &v);
        }
        if (async) {
            while (demand == 0) pump(true, out);
            check(mft->ProcessInput(input, sample.Get(), 0));
            demand--;
            pump(false, out);
        } else {
            check(mft->ProcessInput(input, sample.Get(), 0));
            while (collect(out)) {}
        }
    }
};

}  // namespace

void Readback::read(ID3D11Texture2D* frame, unsigned width, unsigned height, uint8_t* to) {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> context;
    frame->GetDevice(&device);
    device->GetImmediateContext(&context);
    if (!staging) {
        D3D11_TEXTURE2D_DESC d{}; frame->GetDesc(&d);
        d.Usage = D3D11_USAGE_STAGING; d.BindFlags = 0; d.CPUAccessFlags = D3D11_CPU_ACCESS_READ; d.MiscFlags = 0;
        check(device->CreateTexture2D(&d, nullptr, &staging));
    }
    context->CopyResource(staging.Get(), frame);
    D3D11_MAPPED_SUBRESOURCE map{};
    check(context->Map(staging.Get(), 0, D3D11_MAP_READ, 0, &map));
    auto from = static_cast<const uint8_t*>(map.pData);
    for (unsigned y = 0; y < height * 3 / 2; y++) memcpy(to + size_t(y) * width, from + size_t(y) * map.RowPitch, width);
    context->Unmap(staging.Get(), 0);
}

std::unique_ptr<Encoder> make_nvenc(ID3D11Device* device, unsigned w, unsigned h, unsigned fps, unsigned mbps, bool hevc, int speed, bool full) {
    return std::make_unique<Nvenc>(device, w, h, fps, mbps, hevc, speed, full);
}

std::unique_ptr<Encoder> make_mf(ID3D11Device* device, LUID luid, bool hardware, unsigned w, unsigned h, unsigned fps, unsigned mbps, int speed) {
    return std::make_unique<MfEncoder>(device, luid, hardware, w, h, fps, mbps, speed);
}

}  // namespace bloodtray_record
