// Where pictures come from: a monitor through DXGI desktop duplication, a window through
// Windows.Graphics.Capture. The graphics card converts and scales them for the encoder. All of it stays on
// the thread that captures. From QUANT, see capture.h; it carries over QUANT 1.26's way through a display
// interruption. New are the part of a source, the times of the pictures and the encoder of ffmpeg.
#include "capture.h"

#include "mf.h"
#include "screen.h"

#include <algorithm>
#include <cmath>
#include <deque>
#include <memory>
#include <utility>
#include <vector>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
namespace wgc = winrt::Windows::Graphics::Capture;
namespace wdx = winrt::Windows::Graphics::DirectX;

namespace bloodtray_record {
namespace {

// Distinguish temporary desktop access loss (lock screen, session switch)
// from an encoder or window capture permission failure.
void checkDesktop(HRESULT hr) {
    if (hr == E_ACCESSDENIED || hr == DXGI_ERROR_ACCESS_DENIED ||
        hr == DXGI_ERROR_SESSION_DISCONNECTED) throw static_cast<int>(DESKTOP_DENIED);
    check(hr);
}

}  // namespace

struct Desktop {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> context;
    LUID luid{};
    bool com = false, mf = false;
    // Sources.
    ComPtr<IDXGIOutputDuplication> dup;
    RECT bounds{};
    HRESULT released = S_OK;
    // What the duplication was opened with, to open only that again.
    ComPtr<IDXGIOutput> output;
    RECT place{};
    float white = 0;
    int hdrTest = 0;
    // Recent reopens, whether to report one, and whether its first picture is due.
    ULONGLONG reopenedSince = 0;
    int reopens = 0;
    bool reopened = false, renew = false;
    HWND window = nullptr;
    // The captured monitor when it refuses duplication.
    HMONITOR screen = nullptr;
    wdx::Direct3D11::IDirect3DDevice runtime{nullptr};
    wgc::Direct3D11CaptureFramePool pool{nullptr};
    wgc::GraphicsCaptureSession session{nullptr};
    winrt::Windows::Graphics::SizeInt32 poolSize{};
    unsigned synthetic = 0;
    ComPtr<ID3D11Texture2D> source;
    // `source` is the part of the picture that is wanted, which begins at `cutX`, `cutY` of all of it.
    unsigned sourceW = 0, sourceH = 0, fullW = 0, fullH = 0, cutX = 0, cutY = 0;
    RECT crop{};
    bool cursor = false, have = false;
    // Set while the source is an HDR monitor.
    std::unique_ptr<ToneMap> tone;
    wdx::DirectXPixelFormat poolFormat = wdx::DirectXPixelFormat::B8G8R8A8UIntNormalized;
    unsigned index = 0;
    // A test picture turns white for the first 200 ms of every fifth second.
    bool flash = false;
    // Times are in 100 ns since `zero`. `seen` is when the newest picture was made, 0 if nobody said.
    long long zero = 0, slotTime = 0, seen = 0, last = -1;
    // GPU conversion to NV12, rotated through a few textures for MFTs that keep a frame.
    ComPtr<ID3D11VideoDevice> videoDevice;
    ComPtr<ID3D11VideoContext> video;
    ComPtr<ID3D11VideoProcessorEnumerator> formats;
    ComPtr<ID3D11VideoProcessor> processor;
    ComPtr<ID3D11VideoProcessorInputView> inputView;
    ComPtr<ID3D11Texture2D> nv12[4];
    ComPtr<ID3D11VideoProcessorOutputView> outputView[4];
    unsigned slot = 0, slots = 1, width = 0, height = 0, fps = 60;
    // Scaled RGB pictures for a 4:4:4 encode, NV12 otherwise.
    bool full = false, qualityScale = false;
    std::unique_ptr<Encoder> encoder;
    int codec = NV_H264;
    std::deque<Packet> packets;
    // Only the small cursor rectangle needs a GDI-compatible surface.
    // The pointer is drawn into the source. `under` keeps the pixels it
    // covers, so a pointer move restores a small box instead of the frame.
    ComPtr<ID3D11Texture2D> patch, under;
    ComPtr<IDXGISurface1> surface;
    unsigned patchW = 0, patchH = 0;
    bool covered = false;
    LONG coverX = 0, coverY = 0, coverW = 0, coverH = 0;
    // A repeated frame reuses the last converted picture.
    bool converted = false;

    ~Desktop() {
        encoder.reset();
        try {
            if (session) session.Close();
            if (pool) pool.Close();
        } catch (...) {}
        session = nullptr; pool = nullptr; runtime = nullptr;
        if (mf) MFShutdown();
        if (com) CoUninitialize();
    }
    // Takes the size of the whole picture, and finds the part that is wanted in it.
    void measure(unsigned w, unsigned h) {
        fullW = w; fullH = h; cutX = cutY = 0;
        if (crop.right > crop.left && crop.bottom > crop.top && w >= 2 && h >= 2) {
            cutX = std::min<unsigned>(std::max<LONG>(crop.left, 0), w - 2);
            cutY = std::min<unsigned>(std::max<LONG>(crop.top, 0), h - 2);
            w = std::min<unsigned>(crop.right - crop.left, w - cutX);
            h = std::min<unsigned>(crop.bottom - crop.top, h - cutY);
        }
        sourceW = w & ~1u; sourceH = h & ~1u;
    }
    void sourceTexture() {
        D3D11_TEXTURE2D_DESC t{};
        t.Width = sourceW; t.Height = sourceH; t.MipLevels = 1; t.ArraySize = 1; t.SampleDesc.Count = 1;
        t.Format = DXGI_FORMAT_B8G8R8A8_UNORM; t.Usage = D3D11_USAGE_DEFAULT;
        t.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE;
        source.Reset(); covered = false; converted = false;
        check(device->CreateTexture2D(&t, nullptr, &source));
    }
    void prepareVideo() {
        D3D11_VIDEO_PROCESSOR_CONTENT_DESC desc{};
        desc.InputFrameFormat = D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE;
        desc.InputWidth = sourceW; desc.InputHeight = sourceH;
        desc.OutputWidth = width; desc.OutputHeight = height;
        desc.InputFrameRate = desc.OutputFrameRate = {fps, 1};
        desc.Usage = qualityScale && (width != sourceW || height != sourceH)
            ? D3D11_VIDEO_USAGE_OPTIMAL_QUALITY : D3D11_VIDEO_USAGE_OPTIMAL_SPEED;
        inputView.Reset(); processor.Reset(); formats.Reset();
        for (auto& v : outputView) v.Reset();
        check(videoDevice->CreateVideoProcessorEnumerator(&desc, &formats));
        check(videoDevice->CreateVideoProcessor(formats.Get(), 0, &processor));
        D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC in{}; in.ViewDimension = D3D11_VPIV_DIMENSION_TEXTURE2D;
        check(videoDevice->CreateVideoProcessorInputView(source.Get(), formats.Get(), &in, &inputView));
        // NVENC locks its output and unmaps before returning. Only the
        // asynchronous Media Foundation path needs multiple surfaces.
        for (unsigned i = 0; i < slots; i++) {
            if (!nv12[i]) {
                D3D11_TEXTURE2D_DESC t{};
                t.Width = width; t.Height = height; t.MipLevels = 1; t.ArraySize = 1; t.SampleDesc.Count = 1;
                t.Format = full ? DXGI_FORMAT_B8G8R8A8_UNORM : DXGI_FORMAT_NV12; t.Usage = D3D11_USAGE_DEFAULT; t.BindFlags = D3D11_BIND_RENDER_TARGET;
                check(device->CreateTexture2D(&t, nullptr, &nv12[i]));
            }
            D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC out{}; out.ViewDimension = D3D11_VPOV_DIMENSION_TEXTURE2D;
            check(videoDevice->CreateVideoProcessorOutputView(nv12[i].Get(), formats.Get(), &out, &outputView[i]));
        }
        video->VideoProcessorSetStreamAutoProcessingMode(processor.Get(), 0, FALSE);
        video->VideoProcessorSetStreamFrameFormat(processor.Get(), 0, D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE);
        // sRGB desktop in, BT.709 studio range out. The default would be BT.601,
        // which players show with shifted colours for HD video.
        ComPtr<ID3D11VideoContext1> video1;
        if (SUCCEEDED(video.As(&video1))) {
            video1->VideoProcessorSetStreamColorSpace1(processor.Get(), 0, DXGI_COLOR_SPACE_RGB_FULL_G22_NONE_P709);
            video1->VideoProcessorSetOutputColorSpace1(processor.Get(),
                full ? DXGI_COLOR_SPACE_RGB_FULL_G22_NONE_P709 : DXGI_COLOR_SPACE_YCBCR_STUDIO_G22_LEFT_P709);
        } else {
            D3D11_VIDEO_PROCESSOR_COLOR_SPACE in{}, out{};
            out.YCbCr_Matrix = 1; out.Nominal_Range = D3D11_VIDEO_PROCESSOR_NOMINAL_RANGE_16_235;
            if (full) out = in;
            video->VideoProcessorSetStreamColorSpace(processor.Get(), 0, &in);
            video->VideoProcessorSetOutputColorSpace(processor.Get(), &out);
        }
        // Keep the aspect ratio. A window resized after the start is letterboxed.
        const double scale = std::min(double(width) / sourceW, double(height) / sourceH);
        const LONG w = std::min<LONG>(width, LONG(sourceW * scale + 0.5)) & ~1;
        const LONG h = std::min<LONG>(height, LONG(sourceH * scale + 0.5)) & ~1;
        const LONG x = (LONG(width) - w) / 2 & ~1, y = (LONG(height) - h) / 2 & ~1;
        RECT from{0, 0, LONG(sourceW), LONG(sourceH)}, to{x, y, x + w, y + h}, all{0, 0, LONG(width), LONG(height)};
        video->VideoProcessorSetStreamSourceRect(processor.Get(), 0, TRUE, &from);
        video->VideoProcessorSetStreamDestRect(processor.Get(), 0, TRUE, &to);
        video->VideoProcessorSetOutputTargetRect(processor.Get(), TRUE, &all);
        D3D11_VIDEO_COLOR black{};
        if (full) black.RGBA = {0.f, 0.f, 0.f, 1.f}; else black.YCbCr = {0.0625f, 0.5f, 0.5f, 1.f};
        video->VideoProcessorSetOutputBackgroundColor(processor.Get(), !full, &black);
    }
    HRESULT duplicate() {
        ComPtr<IDXGIOutput5> out5;
        if (tone && SUCCEEDED(output.As(&out5))) {
            // Windows hands out the HDR picture only to a per-monitor aware thread.
            const auto before = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            const DXGI_FORMAT wanted[] = {DXGI_FORMAT_R16G16B16A16_FLOAT, DXGI_FORMAT_B8G8R8A8_UNORM};
            const HRESULT hr = out5->DuplicateOutput1(device.Get(), 0, hdrTest ? 1 : 2, wanted, dup.ReleaseAndGetAddressOf());
            if (before) SetThreadDpiAwarenessContext(before);
            if (SUCCEEDED(hr)) return hr;
        }
        ComPtr<IDXGIOutput1> out1; check(output.As(&out1));
        return out1->DuplicateOutput(device.Get(), dup.ReleaseAndGetAddressOf());
    }
    // Windows ends a duplication whenever a game enters or leaves fullscreen or
    // the driver changes how it shows the desktop. If the monitor is still the
    // same, a new duplication is enough: a full restart also builds a new GPU
    // device and encoder, which can be felt on the whole PC and empties the clip
    // buffer. False leaves it to that restart, also when it happens again and again.
    bool reopen() {
        const ULONGLONG now = GetTickCount64();
        if (now - reopenedSince > 5000) { reopenedSince = now; reopens = 0; }
        if (++reopens > 3) return false;
        DXGI_OUTPUT_DESC d{}; MONITORINFO info{}; info.cbSize = sizeof(info);
        if (FAILED(output->GetDesc(&d)) || !GetMonitorInfoW(d.Monitor, &info) || !EqualRect(&info.rcMonitor, &place)) return false;
        if (!hdrTest && hdrWhite(d.Monitor) != white) return false;
        // Only one duplication may exist, so the lost one has to go first.
        dup.Reset();
        HRESULT hr = duplicate();
        // Windows refuses for a moment while it is still switching.
        for (int i = 0; i < 4 && hr == E_ACCESSDENIED; i++) { Sleep(50); hr = duplicate(); }
        if (FAILED(hr)) return false;
        DXGI_OUTDUPL_DESC mode{}; dup->GetDesc(&mode);
        if (mode.ModeDesc.Width != fullW || mode.ModeDesc.Height != fullH ||
            (mode.Rotation != DXGI_MODE_ROTATION_IDENTITY && mode.Rotation != DXGI_MODE_ROTATION_UNSPECIFIED)) return false;
        released = S_OK;
        return renew = reopened = true;
    }
    void open(const Params& p) {
        // C++/WinRT keeps capture factories for the whole process. Without this the
        // last CoUninitialize unloads them and the next window capture crashes.
        static CO_MTA_USAGE_COOKIE keep{};
        static const HRESULT kept = CoIncrementMTAUsage(&keep); (void)kept;
        com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED));
        mf = has_media_foundation() && SUCCEEDED(MFStartup(MF_VERSION, MFSTARTUP_LITE));
        crop = p.crop; zero = p.zero; flash = p.flash;
        // Duplication works only on the GPU that drives the monitor.
        ComPtr<IDXGIAdapter1> owner; ComPtr<IDXGIOutput> out;
        if (p.test <= 0 && !p.window) findOutput(p.monitor, owner, out);
        check(D3D11CreateDevice(owner.Get(), owner ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_HARDWARE, nullptr,
            D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT, nullptr, 0, D3D11_SDK_VERSION,
            &device, nullptr, &context));
        ComPtr<ID3D10Multithread> guard;
        if (SUCCEEDED(context.As(&guard))) guard->SetMultithreadProtected(TRUE);
        ComPtr<IDXGIDevice> dx; check(device.As(&dx));
        ComPtr<IDXGIAdapter> adapter; check(dx->GetAdapter(&adapter));
        DXGI_ADAPTER_DESC ad{}; check(adapter->GetDesc(&ad)); luid = ad.AdapterLuid;
        cursor = p.cursor != 0; fps = p.fps;
        // Tests force the HDR path: a picture 2.5 times brighter, or an SDR desktop read as scRGB.
        const auto hdr = [&](HMONITOR m) {
            white = p.hdr ? (p.test ? 2.5f : 1.f) : hdrWhite(m);
            if (white > 0) tone = std::make_unique<ToneMap>(device.Get(), white, crop);
        };
        // Window capture also serves a monitor that refuses duplication.
        const auto capture = [&](HWND target, HMONITOR monitor) {
            auto interop = winrt::get_activation_factory<wgc::GraphicsCaptureItem, IGraphicsCaptureItemInterop>();
            wgc::GraphicsCaptureItem item{nullptr};
            const auto id = winrt::guid_of<wgc::GraphicsCaptureItem>();
            check(target ? interop->CreateForWindow(target, id, winrt::put_abi(item))
                         : interop->CreateForMonitor(monitor, id, winrt::put_abi(item)));
            winrt::com_ptr<::IInspectable> inspectable;
            check(CreateDirect3D11DeviceFromDXGIDevice(dx.Get(), inspectable.put()));
            runtime = inspectable.as<wdx::Direct3D11::IDirect3DDevice>();
            poolSize = item.Size();
            if (poolSize.Width < 2 || poolSize.Height < 2) throw static_cast<int>(WINDOW_GONE);
            if (tone) poolFormat = wdx::DirectXPixelFormat::R16G16B16A16Float;
            pool = wgc::Direct3D11CaptureFramePool::CreateFreeThreaded(runtime, poolFormat, 2, poolSize);
            session = pool.CreateCaptureSession(item);
            try { session.IsCursorCaptureEnabled(cursor); } catch (...) {}
            try { session.IsBorderRequired(false); } catch (...) {}
            session.StartCapture();
            measure(poolSize.Width, poolSize.Height);
        };
        if (p.test > 0) {
            synthetic = 1;
            if (p.hdr) hdr(nullptr);
            measure(p.test, unsigned(p.test) * 9 / 16);
        } else if (p.window) {
            window = reinterpret_cast<HWND>(p.window);
            if (!IsWindow(window)) throw static_cast<int>(WINDOW_GONE);
            // Windows makes no pictures of a minimized window, and says a wrong size.
            if (IsIconic(window)) throw static_cast<int>(WINDOW_HIDDEN);
            hdr(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST));
            capture(window, nullptr);
        } else {
            DXGI_OUTPUT_DESC d{}; check(out->GetDesc(&d));
            if (!d.AttachedToDesktop || d.Rotation != DXGI_MODE_ROTATION_IDENTITY) throw static_cast<int>(BAD_SOURCE);
            bounds = d.DesktopCoordinates;
            hdr(d.Monitor);
            output = out; hdrTest = p.hdr;
            MONITORINFO info{}; info.cbSize = sizeof(info);
            if (GetMonitorInfoW(d.Monitor, &info)) place = info.rcMonitor;
            const HRESULT hr = p.test ? DXGI_ERROR_UNSUPPORTED : duplicate();
            // Hybrid graphics may refuse for as long as a fullscreen game runs, and
            // other programs may hold all duplications. Trying again would not help.
            if (hr == DXGI_ERROR_UNSUPPORTED || hr == DXGI_ERROR_NOT_CURRENTLY_AVAILABLE) capture(nullptr, screen = d.Monitor);
            else checkDesktop(hr);
            if (dup) {
                // Real pixels. The desktop coordinates above can be scaled or already outdated.
                DXGI_OUTDUPL_DESC mode{}; dup->GetDesc(&mode);
                measure(mode.ModeDesc.Width, mode.ModeDesc.Height);
            }
            if (!sourceW || !sourceH || sourceW > 8192 || sourceH > 8192) throw static_cast<int>(BAD_SIZE);
            bounds = {bounds.left + LONG(cutX), bounds.top + LONG(cutY),
                      bounds.left + LONG(cutX + sourceW), bounds.top + LONG(cutY + sourceH)};
        }
        // Up to 1080p the height is a limit. 1440p and 4K are exact and scale up
        // on the GPU: YouTube gives those uploads a better codec and bitrate.
        width = sourceW; height = sourceH;
        if (p.height && (p.height < sourceH || p.height >= 1440)) {
            height = p.height & ~1u;
            width = unsigned(double(sourceW) * height / sourceH + 0.5) & ~1u;
        }
        if (width < 64 || height < 64 || width > 8192 || height > 8192) throw static_cast<int>(BAD_SIZE);
        sourceTexture();
        check(device.As(&videoDevice)); check(context.As(&video));
        qualityScale = p.preset == 2;
        if (p.full && (p.codec == AUTO || p.codec == NV_H264 || p.codec == NV_HEVC)) {
            full = true;
            try {
                // A fixed-size monitor already supplies the RGB texture NVENC needs.
                // Window capture can resize, so it always uses stable output slots.
                if (pool || width != sourceW || height != sourceH) prepareVideo();
                // HEVC: Windows decodes HEVC 4:4:4 with the HEVC extension, H.264 4:4:4 not at all.
                encoder = make_nvenc(device.Get(), width, height, fps, p.mbps, true, p.preset, true);
                codec = NV_HEVC;
                return;
            } catch (...) {
                full = false;
                for (auto& v : outputView) v.Reset();
                for (auto& t : nv12) t.Reset();
            }
        }
        prepareVideo();
        std::vector<int> order;
        if (p.codec == AUTO) order = {NV_H264, MF_HARDWARE, MF_SOFTWARE, FFMPEG};
        else order = {p.codec};
        int error = NO_ENCODER;
        for (int c : order) {
            try {
                if (c == NV_H264 || c == NV_HEVC)
                    encoder = make_nvenc(device.Get(), width, height, fps, p.mbps, c == NV_HEVC, p.preset, false);
                else if (c == FFMPEG)
                    encoder = make_ffmpeg(device.Get(), p.ffmpeg, width, height, fps, p.mbps, p.preset);
                else {
                    if (!mf) throw static_cast<int>(NO_ENCODER);
                    if (c == MF_HARDWARE && slots == 1) {
                        slots = 4;
                        prepareVideo();
                    }
                    encoder = make_mf(device.Get(), luid, c == MF_HARDWARE, width, height, fps, p.mbps, p.preset);
                }
                codec = c;
                return;
            } catch (int e) {
                error = e;
            } catch (...) {
                error = -1;
            }
        }
        throw error;
    }
    // Takes over a captured picture, HDR or not.
    void take(ID3D11Texture2D* from) {
        D3D11_TEXTURE2D_DESC desc{}; from->GetDesc(&desc);
        if (desc.Format == DXGI_FORMAT_R16G16B16A16_FLOAT && tone) {
            tone->draw(device.Get(), context.Get(), from, source.Get(), sourceW, sourceH);
            return;
        }
        if (desc.Format != DXGI_FORMAT_B8G8R8A8_UNORM) throw static_cast<int>(BAD_FORMAT);
        D3D11_BOX box{cutX, cutY, 0, cutX + sourceW, cutY + sourceH, 1};
        context->CopySubresourceRegion(source.Get(), 0, 0, 0, 0, from, 0, &box);
    }
    void drawPointer(const CURSORINFO& ci) {
        ICONINFO icon{};
        if (!GetIconInfo(ci.hCursor, &icon)) return;
        BITMAP bitmap{};
        const bool ok = GetObjectW(icon.hbmColor ? icon.hbmColor : icon.hbmMask, sizeof(bitmap), &bitmap) != 0;
        DeleteObject(icon.hbmMask); if (icon.hbmColor) DeleteObject(icon.hbmColor);
        if (!ok) return;
        int w = bitmap.bmWidth, h = bitmap.bmHeight / (icon.hbmColor ? 1 : 2);
        int x = ci.ptScreenPos.x - bounds.left - int(icon.xHotspot);
        int y = ci.ptScreenPos.y - bounds.top - int(icon.yHotspot);
        int l = x < 0 ? 0 : x, t = y < 0 ? 0 : y, r = x + w, b = y + h;
        if (r > int(sourceW)) r = int(sourceW);
        if (b > int(sourceH)) b = int(sourceH);
        if (l >= r || t >= b) return;
        if (!patch || patchW != unsigned(w) || patchH != unsigned(h)) {
            surface.Reset(); patch.Reset(); under.Reset();
            D3D11_TEXTURE2D_DESC desc{}; source->GetDesc(&desc);
            desc.Width = patchW = w; desc.Height = patchH = h;
            check(device->CreateTexture2D(&desc, nullptr, &under));
            desc.MiscFlags = D3D11_RESOURCE_MISC_GDI_COMPATIBLE;
            check(device->CreateTexture2D(&desc, nullptr, &patch));
            check(patch.As(&surface));
        }
        D3D11_BOX src{UINT(l), UINT(t), 0, UINT(r), UINT(b), 1};
        context->CopySubresourceRegion(under.Get(), 0, 0, 0, 0, source.Get(), 0, &src);
        covered = true; coverX = l; coverY = t; coverW = r - l; coverH = b - t;
        context->CopySubresourceRegion(patch.Get(), 0, 0, 0, 0, source.Get(), 0, &src);
        HDC dc = nullptr; check(surface->GetDC(FALSE, &dc));
        DrawIconEx(dc, x - l, y - t, ci.hCursor, w, h, 0, nullptr, DI_NORMAL);
        check(surface->ReleaseDC(nullptr));
        D3D11_BOX area{0, 0, 0, UINT(r - l), UINT(b - t), 1};
        context->CopySubresourceRegion(source.Get(), 0, l, t, 0, patch.Get(), 0, &area);
    }
    void uncover() {
        if (!covered) return;
        D3D11_BOX box{0, 0, 0, UINT(coverW), UINT(coverH), 1};
        context->CopySubresourceRegion(source.Get(), 0, coverX, coverY, 0, under.Get(), 0, &box);
        covered = false;
    }
    // True when the source has a frame to encode. An unchanged source is
    // encoded again only for a requested keyframe or a constant frame rate.
    bool acquire(bool key, bool repeat) {
        if (synthetic) {
            ComPtr<ID3D11RenderTargetView> view; check(device->CreateRenderTargetView(source.Get(), nullptr, &view));
            const bool white = flash && slotTime % 50000000 < 2000000;
            const float color[] = {white ? 1.f : 0.2f, white ? 1.f : 0.5f, white ? 1.f : (index % 30) / 30.f, 1.f};
            if (tone) {
                D3D11_TEXTURE2D_DESC t{}; source->GetDesc(&t); t.Format = DXGI_FORMAT_R16G16B16A16_FLOAT;
                ComPtr<ID3D11Texture2D> bright; check(device->CreateTexture2D(&t, nullptr, &bright));
                ComPtr<ID3D11RenderTargetView> target; check(device->CreateRenderTargetView(bright.Get(), nullptr, &target));
                float light[4] = {0, 0, 0, 1};
                for (int i = 0; i < 3; i++) light[i] = 2.5f * (color[i] <= 0.04045f ? color[i] / 12.92f : std::pow((color[i] + 0.055f) / 1.055f, 2.4f));
                context->ClearRenderTargetView(target.Get(), light);
                take(bright.Get());
            } else context->ClearRenderTargetView(view.Get(), color);
            if (cursor) {
                CURSORINFO ci{}; ci.cbSize = sizeof(ci);
                ci.hCursor = LoadCursorW(nullptr, MAKEINTRESOURCEW(32512));
                ci.ptScreenPos = {LONG(index % sourceW), LONG(sourceH - 10)};
                if (ci.hCursor) drawPointer(ci);
            }
            index++;
            converted = false;
            return have = true;
        }
        if (pool) {
            if (window && !IsWindow(window)) throw static_cast<int>(WINDOW_GONE);
            auto frame = pool.TryGetNextFrame();
            // The pool keeps its oldest pictures. Only the newest shows what is there now.
            while (frame) {
                auto newer = pool.TryGetNextFrame();
                if (!newer) break;
                frame.Close();
                frame = newer;
            }
            if (!frame) {
                // An unplugged monitor only stops sending pictures.
                MONITORINFO info{}; info.cbSize = sizeof(info);
                if (screen && !GetMonitorInfoW(screen, &info)) throw static_cast<int>(DXGI_ERROR_ACCESS_LOST);
                return have && (key || repeat);
            }
            auto size = frame.ContentSize();
            seen = frame.SystemRelativeTime().count() - zero;
            ComPtr<ID3D11Texture2D> texture;
            auto access = frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
            check(access->GetInterface(IID_PPV_ARGS(&texture)));
            D3D11_TEXTURE2D_DESC desc{}; texture->GetDesc(&desc);
            if (size.Width != poolSize.Width || size.Height != poolSize.Height) {
                poolSize = size;
                pool.Recreate(runtime, poolFormat, 2, size);
            }
            const unsigned w = std::min<unsigned>(std::max(size.Width, 2), desc.Width) & ~1u;
            const unsigned h = std::min<unsigned>(std::max(size.Height, 2), desc.Height) & ~1u;
            if (w != (fullW & ~1u) || h != (fullH & ~1u)) {
                measure(w, h);
                sourceTexture();
                prepareVideo();
            }
            take(texture.Get());
            frame.Close();
            converted = false;
            return have = true;
        }
        DXGI_OUTDUPL_FRAME_INFO frame{};
        ComPtr<IDXGIResource> resource;
        // A display change may already show when the last frame was returned.
        HRESULT hr = released;
        if (SUCCEEDED(hr)) hr = dup->AcquireNextFrame(have && !renew ? 0 : 50, &frame, &resource);
        if (hr == DXGI_ERROR_WAIT_TIMEOUT) return have && (key || repeat);
        if (hr == DXGI_ERROR_ACCESS_LOST && reopen()) return false;
        checkDesktop(hr);
        // Give the frame back as soon as it is copied. Windows collects new frames
        // only meanwhile, so releasing at the next tick lost every second one.
        struct Release {
            Desktop& d;
            ~Release() { d.released = d.dup->ReleaseFrame(); }
        } release{*this};
        // The first picture after reopening is complete, take it even if nothing moves.
        if (have && !renew && !frame.LastPresentTime.QuadPart) {
            if (!cursor || !frame.LastMouseUpdateTime.QuadPart) return key || repeat;
            uncover();
        } else {
            ComPtr<ID3D11Texture2D> texture; check(resource.As(&texture));
            D3D11_TEXTURE2D_DESC desc{}; texture->GetDesc(&desc);
            // The game changed the resolution after this capture was opened.
            if (desc.Width != fullW || desc.Height != fullH || (desc.Format != DXGI_FORMAT_B8G8R8A8_UNORM && !tone))
                throw static_cast<int>(DXGI_ERROR_ACCESS_LOST);
            take(texture.Get());
            LARGE_INTEGER rate; QueryPerformanceFrequency(&rate);
            const long long at = frame.LastPresentTime.QuadPart;
            if (at) seen = at / rate.QuadPart * 10000000 + at % rate.QuadPart * 10000000 / rate.QuadPart - zero;
            covered = false; renew = false;
            have = true;
        }
        converted = false;
        if (cursor) {
            CURSORINFO ci{}; ci.cbSize = sizeof(ci);
            if (GetCursorInfo(&ci) && ci.flags == CURSOR_SHOWING && PtInRect(&bounds, ci.ptScreenPos)) drawPointer(ci);
        }
        return true;
    }
    // A new picture has the time at which Windows made it, so that it fits the sound. That can be after its
    // turn, as a turn is late on a busy PC. Any other, and those of a constant rate, have that of their turn,
    // unless it was later by more than a picture. Times never go back.
    long long timeOf(long long slot, bool constant) {
        const long long made = std::min(seen, ticks() - zero);
        long long at = seen && (!constant || made > slot + 10000000 / fps) ? made : slot;
        seen = 0;
        return last = std::max(at, last + 1000);
    }
    void encode(bool key, long long ts) {
        if (full && !processor) {
            encoder->encode(source.Get(), ts, key, packets);
            return;
        }
        // An unchanged source reuses the last converted picture without a new blit.
        if (!converted) {
            slot = (slot + 1) % slots;
            D3D11_VIDEO_PROCESSOR_STREAM stream{}; stream.Enable = TRUE; stream.pInputSurface = inputView.Get();
            check(video->VideoProcessorBlt(processor.Get(), outputView[slot].Get(), 0, 1, &stream));
            converted = true;
        }
        encoder->encode(nv12[slot].Get(), ts, key, packets);
    }
};

Desktop* open_desktop(const Params& p) {
    auto d = std::make_unique<Desktop>();
    d->open(p);
    return d.release();
}
void close_desktop(Desktop* d) noexcept { delete d; }

void desktop_size(Desktop* d, unsigned& w, unsigned& h, int& codec, bool& full) {
    w = d->width; h = d->height; codec = d->codec; full = d->full;
}

int desktop_frame(Desktop* d, bool key, bool repeat, long long slot) {
    d->slotTime = slot;
    if (!d->acquire(key, repeat)) {
        d->encoder->poll(d->packets);
        return std::exchange(d->reopened, false) ? 2 : 0;
    }
    d->encode(key, d->timeOf(slot, repeat));
    return 1;
}

std::deque<Packet>& desktop_packets(Desktop* d) { return d->packets; }
void desktop_poll(Desktop* d) { d->encoder->poll(d->packets); }

}  // namespace bloodtray_record
