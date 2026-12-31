// Sound between the PC and the phone: what the PC plays goes out as numbers, and what the phone hears is
// played on a device. Each stream has a thread of its own, and hands its sound over through a queue.
#include "common.h"
#include <audioclient.h>
#include <audioclientactivationparams.h>
#include <avrt.h>
#include <mmdeviceapi.h>
#include <wrl/client.h>
#include <wrl/implements.h>
#include <atomic>
#include <memory>
#include <mutex>
#include <thread>
#include <vector>

using Microsoft::WRL::ComPtr;

namespace {
constexpr uint32_t Rate = 48000;
// PKEY_Device_FriendlyName, the name of a device as Windows shows it.
const PROPERTYKEY FriendlyName{{0xa45c254e, 0xdf1c, 0x4efd, {0x80, 0x20, 0x67, 0xd1, 0x46, 0xa8, 0x50, 0xe0}}, 14};
// What is older than this when it is fetched or played is let go, so that nothing lags behind.
constexpr size_t MostHeard = Rate * 2 / 4, MostPlayed = Rate * 3 / 20;
// What waits before it is played, so that it does not stutter.
constexpr size_t Cushion = Rate / 25;

struct Stream {
    bool plays = false;
    DWORD pid = 0;
    std::wstring device;
    std::thread thread;
    std::mutex lock;
    // Two samples a frame of what is heard, one of what is to be played.
    std::vector<int16_t> samples;
    std::atomic<bool> stop{false};
    // 0 while it starts, 1 once it runs, or the error of Windows.
    std::atomic<int32_t> state{0};
};

std::mutex table;
std::vector<std::pair<uint64_t, std::shared_ptr<Stream>>> streams;
uint64_t last = 0;

std::shared_ptr<Stream> find(uint64_t number) {
    std::lock_guard guard(table);
    for (auto& [n, one] : streams)
        if (n == number) return one;
    return {};
}

WAVEFORMATEX format(WORD channels) {
    WAVEFORMATEX f{};
    f.wFormatTag = WAVE_FORMAT_PCM;
    f.nChannels = channels;
    f.nSamplesPerSec = Rate;
    f.wBitsPerSample = 16;
    f.nBlockAlign = static_cast<WORD>(channels * 2);
    f.nAvgBytesPerSec = Rate * f.nBlockAlign;
    return f;
}

constexpr DWORD Convert = AUDCLNT_STREAMFLAGS_EVENTCALLBACK | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;

HRESULT open_device(const std::wstring& id, ComPtr<IAudioClient>& client) {
    ComPtr<IMMDeviceEnumerator> all;
    ComPtr<IMMDevice> device;
    HRESULT hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all));
    if (SUCCEEDED(hr)) hr = id.empty() ? all->GetDefaultAudioEndpoint(eRender, eConsole, &device) : all->GetDevice(id.c_str(), &device);
    ComPtr<IMMEndpoint> end;
    if (SUCCEEDED(hr)) hr = device.As(&end);
    EDataFlow way = eAll;
    if (SUCCEEDED(hr)) hr = end->GetDataFlow(&way);
    if (SUCCEEDED(hr) && way != eRender) hr = E_INVALIDARG;
    if (SUCCEEDED(hr)) hr = device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &client);
    return hr;
}

// Windows answers on a thread of its own, maybe after nobody waits any more: so the event is counted with it.
class Answer : public Microsoft::WRL::RuntimeClass<Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>,
                   Microsoft::WRL::FtmBase, IActivateAudioInterfaceCompletionHandler> {
public:
    Handle done{CreateEventW(nullptr, FALSE, FALSE, nullptr)};
    IFACEMETHODIMP ActivateCompleted(IActivateAudioInterfaceAsyncOperation*) override {
        SetEvent(done.h);
        return S_OK;
    }
};

// Only what one program and those that it started play.
HRESULT open_program(const Stream& s, ComPtr<IAudioClient>& client) {
    AUDIOCLIENT_ACTIVATION_PARAMS wish{};
    wish.ActivationType = AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
    wish.ProcessLoopbackParams.TargetProcessId = s.pid;
    wish.ProcessLoopbackParams.ProcessLoopbackMode = PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
    PROPVARIANT packed{};
    packed.vt = VT_BLOB;
    packed.blob.cbSize = sizeof(wish);
    packed.blob.pBlobData = reinterpret_cast<BYTE*>(&wish);
    auto answer = Microsoft::WRL::Make<Answer>();
    if (!answer || !answer->done) return E_OUTOFMEMORY;
    ComPtr<IActivateAudioInterfaceAsyncOperation> asked;
    HRESULT hr = ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, __uuidof(IAudioClient), &packed, answer.Get(), &asked);
    if (FAILED(hr)) return hr;
    for (int i = 0; WaitForSingleObject(answer->done.h, 50) != WAIT_OBJECT_0; ++i)
        if (s.stop || i >= 100) return HRESULT_FROM_WIN32(ERROR_TIMEOUT);
    HRESULT result = E_FAIL;
    ComPtr<IUnknown> made;
    hr = asked->GetActivateResult(&result, &made);
    if (SUCCEEDED(hr)) hr = result;
    if (SUCCEEDED(hr)) hr = made.As(&client);
    return hr;
}

struct ProAudio {
    DWORD index = 0;
    HANDLE handle = AvSetMmThreadCharacteristicsW(L"Pro Audio", &index);
    ProAudio() = default;
    ~ProAudio() { if (handle) AvRevertMmThreadCharacteristics(handle); }
    ProAudio(const ProAudio&) = delete;
    ProAudio& operator=(const ProAudio&) = delete;
};

HRESULT hear(Stream& s) {
    ComPtr<IAudioClient> client;
    HRESULT hr = s.pid ? open_program(s, client) : open_device(s.device, client);
    if (FAILED(hr)) return hr;
    const WAVEFORMATEX f = format(2);
    if (FAILED(hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, Convert | AUDCLNT_STREAMFLAGS_LOOPBACK, 200000, 0, &f, nullptr))) return hr;
    const Handle ready(CreateEventW(nullptr, FALSE, FALSE, nullptr));
    ComPtr<IAudioCaptureClient> reader;
    if (!ready) return E_OUTOFMEMORY;
    if (FAILED(hr = client->SetEventHandle(ready.h))) return hr;
    if (FAILED(hr = client->GetService(IID_PPV_ARGS(&reader)))) return hr;
    if (FAILED(hr = client->Start())) return hr;
    s.state = 1;
    const ProAudio fast;
    while (!s.stop && SUCCEEDED(hr)) {
        WaitForSingleObject(ready.h, 40);
        UINT32 next = 0;
        while (!s.stop && SUCCEEDED(hr = reader->GetNextPacketSize(&next)) && next) {
            BYTE* bytes = nullptr;
            UINT32 frames = 0;
            DWORD about = 0;
            if (FAILED(hr = reader->GetBuffer(&bytes, &frames, &about, nullptr, nullptr))) break;
            {
                std::lock_guard guard(s.lock);
                const auto* from = reinterpret_cast<const int16_t*>(bytes);
                if (about & AUDCLNT_BUFFERFLAGS_SILENT) s.samples.insert(s.samples.end(), frames * 2, 0);
                else s.samples.insert(s.samples.end(), from, from + frames * 2);
                if (s.samples.size() > MostHeard) s.samples.erase(s.samples.begin(), s.samples.end() - MostHeard);
            }
            if (FAILED(hr = reader->ReleaseBuffer(frames))) break;
        }
    }
    client->Stop();
    return hr;
}

HRESULT play(Stream& s) {
    ComPtr<IAudioClient> client;
    HRESULT hr = open_device(s.device, client);
    if (FAILED(hr)) return hr;
    const WAVEFORMATEX f = format(1);
    if (FAILED(hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, Convert, 400000, 0, &f, nullptr))) return hr;
    const Handle ready(CreateEventW(nullptr, FALSE, FALSE, nullptr));
    ComPtr<IAudioRenderClient> writer;
    UINT32 size = 0;
    if (!ready) return E_OUTOFMEMORY;
    if (FAILED(hr = client->SetEventHandle(ready.h))) return hr;
    if (FAILED(hr = client->GetBufferSize(&size))) return hr;
    if (FAILED(hr = client->GetService(IID_PPV_ARGS(&writer)))) return hr;
    if (FAILED(hr = client->Start())) return hr;
    s.state = 1;
    const ProAudio fast;
    bool cushioned = false;
    while (!s.stop) {
        WaitForSingleObject(ready.h, 40);
        UINT32 waiting = 0;
        if (FAILED(hr = client->GetCurrentPadding(&waiting))) break;
        std::lock_guard guard(s.lock);
        if (s.samples.size() > MostPlayed) s.samples.erase(s.samples.begin(), s.samples.end() - Cushion);
        if (s.samples.empty() && !waiting) cushioned = false;
        if (!cushioned && s.samples.size() < Cushion) continue;
        cushioned = true;
        const size_t free = size - waiting, frames = s.samples.size() < free ? s.samples.size() : free;
        if (!frames) continue;
        BYTE* bytes = nullptr;
        if (FAILED(hr = writer->GetBuffer(static_cast<UINT32>(frames), &bytes))) break;
        memcpy(bytes, s.samples.data(), frames * 2);
        s.samples.erase(s.samples.begin(), s.samples.begin() + static_cast<ptrdiff_t>(frames));
        if (FAILED(hr = writer->ReleaseBuffer(static_cast<UINT32>(frames), 0))) break;
    }
    client->Stop();
    return hr;
}
}  // namespace

// The devices that play, the default one first: its number and its name.
extern "C" uint64_t bloodtray_link_outputs(uint8_t* out, size_t room) {
    const Apartment com;
    ComPtr<IMMDeviceEnumerator> all;
    ComPtr<IMMDeviceCollection> list;
    UINT count = 0;
    if (!com.ok() || FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all))) ||
        FAILED(all->EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE, &list)) || FAILED(list->GetCount(&count))) return 0;
    std::string first, rest, chosen;
    ComPtr<IMMDevice> usual;
    LPWSTR id = nullptr;
    if (SUCCEEDED(all->GetDefaultAudioEndpoint(eRender, eConsole, &usual)) && SUCCEEDED(usual->GetId(&id))) {
        chosen = narrow(id);
        CoTaskMemFree(id);
    }
    for (UINT i = 0; i < count; ++i) {
        ComPtr<IMMDevice> device;
        ComPtr<IPropertyStore> about;
        if (FAILED(list->Item(i, &device)) || FAILED(device->GetId(&id))) continue;
        const std::string number = narrow(id);
        CoTaskMemFree(id);
        PROPVARIANT name{};
        if (SUCCEEDED(device->OpenPropertyStore(STGM_READ, &about)) && SUCCEEDED(about->GetValue(FriendlyName, &name)) && name.vt == VT_LPWSTR)
            (number == chosen ? first : rest) += number + "\t" + plain(narrow(name.pwszVal)) + "\n";
        PropVariantClear(&name);
    }
    return give(first + rest, out, room);
}

// Begins to play on the device `id`, or to hear what it plays, the default one for "". With `pid` only
// what that program plays is heard.
extern "C" uint64_t bloodtray_link_sound_open(uint32_t plays, const uint8_t* id, size_t length, uint32_t pid) {
    auto s = std::make_shared<Stream>();
    s->plays = plays != 0;
    s->pid = pid;
    s->device = wide(id, length);
    s->thread = std::thread([p = s.get()] {
        const Apartment com;
        const HRESULT hr = !com.ok() ? com.result : p->plays ? play(*p) : hear(*p);
        if (FAILED(hr)) p->state = hr;
    });
    std::lock_guard guard(table);
    streams.emplace_back(++last, std::move(s));
    return last;
}

// 0 while it starts, 1 once it runs, less than 0 when it has failed.
extern "C" int32_t bloodtray_link_sound_state(uint64_t number) {
    const auto s = find(number);
    return s ? s->state.load() : -1;
}

// Takes what has been heard, 16 bits a sample, left and right in turns. Gives the count of bytes.
extern "C" uint64_t bloodtray_link_sound_read(uint64_t number, uint8_t* out, size_t room) {
    const auto s = find(number);
    if (!s || s->plays) return 0;
    std::lock_guard guard(s->lock);
    size_t count = s->samples.size() * 2;
    if (count > room) count = room / 4 * 4;
    if (count) memcpy(out, s->samples.data(), count);
    s->samples.erase(s->samples.begin(), s->samples.begin() + static_cast<ptrdiff_t>(count / 2));
    return count;
}

// Has these samples of 16 bits, one a frame, played `per_cent` as loud.
extern "C" void bloodtray_link_sound_write(uint64_t number, const uint8_t* from, size_t length, uint32_t per_cent) {
    const auto s = find(number);
    if (!s || !s->plays) return;
    const int32_t loud = per_cent < 100 ? static_cast<int32_t>(per_cent) : 100;
    std::lock_guard guard(s->lock);
    for (size_t at = 0; at + 2 <= length; at += 2) {
        const auto sample = static_cast<int16_t>(from[at] | from[at + 1] << 8);
        s->samples.push_back(static_cast<int16_t>(sample * loud / 100));
    }
}

extern "C" void bloodtray_link_sound_close(uint64_t number) {
    std::shared_ptr<Stream> s;
    {
        std::lock_guard guard(table);
        for (size_t i = 0; i < streams.size(); ++i)
            if (streams[i].first == number) {
                s = std::move(streams[i].second);
                streams.erase(streams.begin() + static_cast<ptrdiff_t>(i));
                break;
            }
    }
    if (!s) return;
    s->stop = true;
    if (s->thread.joinable()) s->thread.join();
}

extern "C" uint32_t bloodtray_link_own_pid() { return GetCurrentProcessId(); }
