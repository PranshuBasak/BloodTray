// The computer's sound and the microphone, mixed into blocks of 20 ms on the clock of the pictures.
//
// One thread reads the devices and mixes. A block is mixed a while after its time, when every device has had
// time to deliver, so a late packet costs nothing but memory. A device that goes away leaves silence and is
// looked for every two seconds.
#include "capture.h"
#include "sound.h"

#include <audioclient.h>
#include <audioclientactivationparams.h>
#include <mmdeviceapi.h>
#include <propsys.h>
#include <wrl/implements.h>

namespace bloodtray_record {
namespace {

// PKEY_Device_FriendlyName, whose header wants to be included in an order of its own.
constexpr PROPERTYKEY FRIENDLY_NAME{{0xa45c254e, 0xdf1c, 0x4efd, {0x80, 0x20, 0x67, 0xd1, 0x46, 0xa8, 0x50, 0xe0}}, 14};

constexpr long long SECOND = 10000000;
// How long after its time a block is mixed.
constexpr long long LATE = SECOND / 5;
constexpr long long RETRY = 2 * SECOND;

uint32_t pack(bool system, int system_gain, bool mic, int mic_gain) {
    return uint32_t(std::clamp(system_gain, 0, 200)) | (system ? 1u << 15 : 0) |
           uint32_t(std::clamp(mic_gain, 0, 200)) << 16 | (mic ? 1u << 31 : 0);
}

WAVEFORMATEX wanted() {
    WAVEFORMATEX f{};
    f.wFormatTag = WAVE_FORMAT_IEEE_FLOAT;
    f.nChannels = 2;
    f.nSamplesPerSec = RATE;
    f.wBitsPerSample = 32;
    f.nBlockAlign = 8;
    f.nAvgBytesPerSec = RATE * 8;
    return f;
}

struct Activated : Microsoft::WRL::RuntimeClass<Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>,
                                               Microsoft::WRL::FtmBase, IActivateAudioInterfaceCompletionHandler> {
    HANDLE done = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    ~Activated() { CloseHandle(done); }
    STDMETHOD(ActivateCompleted)(IActivateAudioInterfaceAsyncOperation*) override {
        SetEvent(done);
        return S_OK;
    }
};

ComPtr<IAudioClient> client_of_process(unsigned process) {
    AUDIOCLIENT_ACTIVATION_PARAMS params{};
    params.ActivationType = AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
    params.ProcessLoopbackParams.TargetProcessId = process;
    params.ProcessLoopbackParams.ProcessLoopbackMode = PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
    PROPVARIANT value{};
    value.vt = VT_BLOB;
    value.blob.cbSize = sizeof(params);
    value.blob.pBlobData = reinterpret_cast<BYTE*>(&params);
    auto handler = Microsoft::WRL::Make<Activated>();
    ComPtr<IActivateAudioInterfaceAsyncOperation> operation;
    check(ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, __uuidof(IAudioClient), &value, handler.Get(), &operation));
    if (WaitForSingleObject(handler->done, 5000) != WAIT_OBJECT_0) throw static_cast<int>(HRESULT_FROM_WIN32(ERROR_TIMEOUT));
    HRESULT result = E_FAIL;
    ComPtr<IUnknown> found;
    check(operation->GetActivateResult(&result, &found));
    check(result);
    ComPtr<IAudioClient> client;
    check(found.As(&client));
    return client;
}

// Of the sound of this program itself, which only tests take: when it began after a second of silence.
struct Onsets {
    std::mutex mutex;
    std::vector<int64_t> list;
    long long quiet = -SECOND;  // When there was last something to hear.
    void look(const float* x, UINT32 n, long long at) {
        std::lock_guard lock(mutex);
        for (UINT32 i = 0; i < n; i++) {
            if (std::fabs(x[i * 2]) < 0.0004f) continue;
            const long long t = at + (long long)i * SECOND / RATE;
            if (t - quiet > SECOND) list.push_back(t);
            quiet = t;
        }
    }
    void clear() {
        std::lock_guard lock(mutex);
        list.clear();
        quiet = -SECOND;
    }
};
Onsets& onsets() { static Onsets o; return o; }

struct Device {
    bool own = false;
    ComPtr<IAudioClient> client;
    ComPtr<IAudioCaptureClient> reader;
    std::wstring id;

    static ComPtr<IMMDevice> find(const std::wstring& id, bool mic) {
        ComPtr<IMMDeviceEnumerator> list;
        check(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&list)));
        ComPtr<IMMDevice> device;
        if (id.empty()) check(list->GetDefaultAudioEndpoint(mic ? eCapture : eRender, eConsole, &device));
        else check(list->GetDevice(id.c_str(), &device));
        ComPtr<IMMEndpoint> end;
        EDataFlow flow;
        check(device.As(&end));
        check(end->GetDataFlow(&flow));
        if (flow != (mic ? eCapture : eRender)) throw static_cast<int>(E_INVALIDARG);
        return device;
    }
    static std::wstring name(IMMDevice* device) {
        LPWSTR text = nullptr;
        if (FAILED(device->GetId(&text))) return {};
        std::wstring id(text);
        CoTaskMemFree(text);
        return id;
    }
    void prepare(bool loopback) {
        WAVEFORMATEX format = wanted();
        // A second of room, as the thread can be held up by a device that takes long to open.
        check(client->Initialize(AUDCLNT_SHAREMODE_SHARED,
            (loopback ? AUDCLNT_STREAMFLAGS_LOOPBACK : 0) | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
            SECOND, 0, &format, nullptr));
    }
    void start() {
        check(client->GetService(IID_PPV_ARGS(&reader)));
        check(client->Start());
    }
    void open(const std::wstring& wish, bool mic) {
        auto device = find(wish, mic);
        check(device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &client));
        prepare(!mic);
        start();
        id = name(device.Get());
    }
    void open_process(unsigned process) {
        client = client_of_process(process);
        own = true;
        onsets().clear();
        prepare(true);
        start();
    }
    void close() {
        if (client) client->Stop();
        reader.Reset();
        client.Reset();
    }
    void poll(Timeline& line, long long zero) {
        UINT32 waiting = 0;
        for (check(reader->GetNextPacketSize(&waiting)); waiting; check(reader->GetNextPacketSize(&waiting))) {
            BYTE* data = nullptr;
            UINT32 n = 0;
            DWORD flags = 0;
            UINT64 position = 0, at = 0;
            const HRESULT hr = reader->GetBuffer(&data, &n, &flags, &position, &at);
            check(hr);
            if (hr == AUDCLNT_S_BUFFER_EMPTY || !n) break;
            // Without a time, it follows on what came before.
            int64_t sample = (flags & AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR) || !at
                ? (line.end() >= 0 ? line.end() : samples_of(ticks() - zero) - n)
                : samples_of(static_cast<long long>(at) - zero);
            if (own && !(flags & AUDCLNT_BUFFERFLAGS_SILENT)) onsets().look(reinterpret_cast<const float*>(data), n, static_cast<long long>(at) - zero);
            line.put((flags & AUDCLNT_BUFFERFLAGS_SILENT) ? nullptr : reinterpret_cast<const float*>(data), n, sample,
                     (flags & AUDCLNT_BUFFERFLAGS_DATA_DISCONTINUITY) != 0);
            check(reader->ReleaseBuffer(n));
        }
    }
    ~Device() { close(); }
};

struct Source {
    Device device;
    Timeline line;
    bool open = false, reported = false;
    long long retry = 0, checked = 0;
    void stop() {
        device.close();
        line.forget();
        open = reported = false;
        retry = 0;
    }
    // Reads what is there. True if the device has just gone.
    template <class Open> bool step(long long now, long long zero, bool follow, bool mic, Open open_device) {
        if (!open) {
            if (now < retry) return false;
            try {
                open_device(device);
                open = true;
                checked = now;
            } catch (...) {}
        }
        if (open) {
            try {
                device.poll(line, zero);
                // Another device may have become the usual one, as when headphones are put in.
                if (follow && now - checked > RETRY) {
                    checked = now;
                    auto usual = Device::find(L"", mic);
                    if (Device::name(usual.Get()) != device.id) {
                        device.close();
                        open = false;
                        retry = 0;
                        return false;
                    }
                }
                reported = false;
                return false;
            } catch (...) {}
        }
        device.close();
        open = false;
        retry = now + RETRY;
        const bool first = !reported;
        reported = true;
        return first;
    }
};

// 1 kHz during the first 200 ms of every fifth second, as the test pictures flash.
void beep(Timeline& line, int64_t from, int64_t until) {
    std::vector<float> x;
    for (int64_t i = from; i < until; i++) {
        const bool on = i % (5 * RATE) < RATE / 5;
        const float v = on ? 0.25f * float(std::sin(double(i % RATE) * 6.283185307179586 / 48)) : 0;
        x.push_back(v);
        x.push_back(v);
    }
    line.put(x.data(), until - from, from, false);
}

}  // namespace

Sound::Sound(const SoundParams& p) : p_(p) {
    levels_ = pack(p.system, p.system_gain, p.mic, p.mic_gain);
    thread_ = std::thread([this] {
        try { run(); } catch (...) {}
        ended_ = true;
        std::lock_guard lock(mutex_);
        for (auto& w : listeners_) if (auto l = w.lock()) l->ended();
        listeners_.clear();
    });
}

Sound::~Sound() {
    live_ = false;
    if (thread_.joinable()) thread_.join();
}

void Sound::set(bool system, int system_gain, bool mic, int mic_gain) { levels_ = pack(system, system_gain, mic, mic_gain); }

void Sound::keep(size_t blocks) {
    std::lock_guard lock(mutex_);
    keep_ = std::max<size_t>(blocks, 1);
}

void Sound::listen(const std::shared_ptr<Listener>& l, long long from) {
    std::lock_guard lock(mutex_);
    for (auto& b : history_) if ((b.index + 1) * (SECOND / 50) > from) l->block(b);
    if (ended_) l->ended();
    else listeners_.push_back(l);
}

size_t Sound::bytes() {
    std::lock_guard lock(mutex_);
    return history_.size() * BLOCK * 4;
}

void Sound::deliver(Block b) {
    std::lock_guard lock(mutex_);
    std::erase_if(listeners_, [&](auto& w) {
        auto l = w.lock();
        if (l) l->block(b);
        return !l;
    });
    history_.push_back(std::move(b));
    while (history_.size() > keep_) history_.pop_front();
}

void Sound::run() {
    const bool com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED));
    static const auto silence = std::make_shared<const Pcm>(size_t(BLOCK) * 2);
    {
        Source system, mic;
        int64_t made = 0, toned = 0;
        std::vector<float> sum(size_t(BLOCK) * 2);
        for (;;) {
            // Read first: it may go to its end with this turn.
            const bool live = live_;
            const uint32_t levels = levels_;
            const long long now = ticks() - p_.zero;
            if (p_.kind == TONE) {
                beep(system.line, toned, samples_of(now));
                toned = samples_of(now);
            } else if (levels & 1u << 15) {
                if (system.step(now, p_.zero, p_.kind == DEVICES && p_.output.empty(), false, [&](Device& d) {
                        if (p_.kind == LOST) throw 1;
                        if (p_.kind == PROCESS) d.open_process(p_.process);
                        else d.open(p_.output, false);
                    })) news_ |= 1;
            } else if (system.open || system.reported) system.stop();
            if (p_.kind != TONE && p_.kind != PROCESS && (levels & 1u << 31)) {
                if (mic.step(now, p_.zero, p_.input.empty(), true, [&](Device& d) {
                        if (p_.kind == LOST) throw 1;
                        d.open(p_.input, true);
                    })) news_ |= 2;
            } else if (mic.open || mic.reported) mic.stop();
            const long long until = ticks() - p_.zero - LATE;
            while ((made + 1) * (SECOND / 50) <= until) {
                std::fill(sum.begin(), sum.end(), 0.f);
                system.line.mix(sum.data(), made * BLOCK, BLOCK, float(levels & 0xff) / 100);
                mic.line.mix(sum.data(), made * BLOCK, BLOCK, float(levels >> 16 & 0xff) / 100);
                auto pcm = silence;
                if (std::any_of(sum.begin(), sum.end(), [](float v) { return v != 0; })) {
                    auto made_pcm = std::make_shared<Pcm>(sum.size());
                    for (size_t i = 0; i < sum.size(); i++) {
                        const float v = std::isfinite(sum[i]) ? std::clamp(sum[i], -1.f, 1.f) : 0;
                        (*made_pcm)[i] = int16_t(std::lround(v * 32767));
                    }
                    pcm = made_pcm;
                }
                deliver(Block{made++, std::move(pcm)});
            }
            if (!live) break;
            Sleep(10);
        }
    }
    if (com) CoUninitialize();
}

std::string sound_devices() {
    std::string lines;
    const bool com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED));
    try {
        ComPtr<IMMDeviceEnumerator> list;
        check(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&list)));
        for (const bool mic : {false, true}) {
            ComPtr<IMMDeviceCollection> found;
            UINT count = 0;
            check(list->EnumAudioEndpoints(mic ? eCapture : eRender, DEVICE_STATE_ACTIVE, &found));
            check(found->GetCount(&count));
            for (UINT i = 0; i < count; i++) {
                ComPtr<IMMDevice> device;
                ComPtr<IPropertyStore> store;
                if (FAILED(found->Item(i, &device)) || FAILED(device->OpenPropertyStore(STGM_READ, &store))) continue;
                PROPVARIANT value;
                PropVariantInit(&value);
                std::wstring title;
                if (SUCCEEDED(store->GetValue(FRIENDLY_NAME, &value)) && value.vt == VT_LPWSTR) title = value.pwszVal;
                PropVariantClear(&value);
                for (auto& c : title) if (c < 32) c = L' ';
                const auto id = Device::name(device.Get());
                if (!id.empty() && !title.empty()) lines += narrow(id) + '\t' + narrow(title) + '\t' + (mic ? '1' : '0') + '\n';
            }
        }
    } catch (...) {}
    if (com) CoUninitialize();
    return lines;
}

uint64_t process_onsets(int64_t* out, uint64_t room) {
    std::lock_guard lock(onsets().mutex);
    const auto& list = onsets().list;
    const uint64_t n = std::min<uint64_t>(room, list.size());
    std::copy(list.end() - ptrdiff_t(n), list.end(), out);
    return n;
}

int32_t try_loopback() {
    const bool com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED));
    int32_t result = 0;
    try {
        Device d;
        auto device = Device::find(L"", false);
        check(device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &d.client));
        d.prepare(true);
        // Never started: nothing is heard.
        d.client.Reset();
    } catch (int e) { result = e; } catch (...) { result = -1; }
    if (com) CoUninitialize();
    return result;
}

}  // namespace bloodtray_record
