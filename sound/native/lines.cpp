// Sound that goes through BloodTray while it plays. A line takes sound from a microphone or from a program,
// lets Blood work on it in blocks of 10 ms, and plays it on a device or keeps it for a file. Here are only
// the streams of Windows and the queues between the threads; what is done with the sound is Blood's.
//
// Threads: each line has one that captures and one that plays. A third, Blood's, works on all lines, and a
// fourth takes away what is kept. Between them there are only queues of a fixed size with one writer and one
// reader, and numbers that are read and written whole: nobody who has sound in hand waits for a lock.
#include "com.h"
#include <audioclient.h>
#include <audioclientactivationparams.h>
#include <avrt.h>
#include <mmdeviceapi.h>
#include <wrl/client.h>
#include <wrl/implements.h>
#include <atomic>
#include <cmath>
#include <new>
#include <thread>

using Microsoft::WRL::ComPtr;

namespace {

constexpr uint32_t Slots = 16, Rate = 48000, Block = 480, Params = 16, Meters = 8;
// Two samples a frame. A sixth of a second on the way, and five seconds of one sample a frame for a file.
constexpr uint32_t WaySize = 1 << 14, KeptSize = 1 << 18;
// What may wait before Blood: more means that somebody stood still, and is let go so that nothing lags.
constexpr uint32_t MostWaiting = (Block + 1920) * 2;

enum From : uint32_t { Nothing = 0, Microphone = 1, Program = 2 };
enum State : uint32_t { Free = 0, Ready, Starting, Live, Ended, Closing };

// A queue with one writer and one reader. Its positions only grow.
struct Queue {
    float* data = nullptr;
    uint32_t mask = 0;
    std::atomic<uint64_t> written{0}, taken{0};

    bool make(uint32_t size) {
        if (!data) data = new (std::nothrow) float[size];
        mask = size - 1;
        written = 0;
        taken = 0;
        return data != nullptr;
    }
    uint32_t waiting() const { return static_cast<uint32_t>(written.load(std::memory_order_acquire) - taken.load(std::memory_order_acquire)); }
    uint32_t room() const { return mask + 1 - waiting(); }
    // All of it or nothing.
    bool put(const float* from, uint32_t count) {
        if (!data || room() < count) return false;
        const uint64_t at = written.load(std::memory_order_relaxed);
        for (uint32_t i = 0; i < count; ++i) data[(at + i) & mask] = from ? from[i] : 0.0f;
        written.store(at + count, std::memory_order_release);
        return true;
    }
    bool take(float* to, uint32_t count) {
        if (!data || waiting() < count) return false;
        const uint64_t at = taken.load(std::memory_order_relaxed);
        for (uint32_t i = 0; i < count; ++i) to[i] = data[(at + i) & mask];
        taken.store(at + count, std::memory_order_release);
        return true;
    }
    void skip(uint32_t count) { taken.fetch_add(count, std::memory_order_acq_rel); }
};

struct Slot {
    std::atomic<uint32_t> state{Free}, turn{0}, users{0};
    std::atomic<bool> stop{false}, dropped{false};
    std::atomic<int32_t> code{0};
    std::atomic<float> params[Params], meters[Meters];
    From from = Nothing;
    uint32_t pid = 0;
    wchar_t source[512] = {}, target[512] = {};
    bool plays = false, keeps = false;
    HANDLE play_event = nullptr;
    Queue in, out, kept;
};

// Never freed: a thread that comes late finds memory that is still there, and sees that its turn is over.
Slot slots[Slots];
// Only for opening and closing, never on a thread that has sound in hand.
SRWLOCK table = SRWLOCK_INIT;

HANDLE wake() {
    static HANDLE event = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    return event;
}

struct Locked {
    Locked() { AcquireSRWLockExclusive(&table); }
    ~Locked() { ReleaseSRWLockExclusive(&table); }
    Locked(const Locked&) = delete;
    Locked& operator=(const Locked&) = delete;
};

uint64_t handle_of(uint32_t slot) { return (static_cast<uint64_t>(slots[slot].turn.load()) << 8) | (slot + 1); }

// Whoever uses a line says so, and one that is used is not given to anybody else.
struct Use {
    Slot* slot = nullptr;
    explicit Use(uint64_t handle) {
        const uint64_t place = handle & 0xff;
        if (!place || place > Slots) return;
        Slot& s = slots[place - 1];
        s.users.fetch_add(1);
        const uint32_t state = s.state.load();
        if (state == Free || state == Closing || s.turn.load() != (handle >> 8)) {
            s.users.fetch_sub(1);
            return;
        }
        slot = &s;
    }
    ~Use() { if (slot) slot->users.fetch_sub(1); }
    Use(const Use&) = delete;
    Use& operator=(const Use&) = delete;
    explicit operator bool() const { return slot != nullptr; }
    Slot* operator->() const { return slot; }
};

void raise(std::atomic<float>& meter, float value) {
    float old = meter.load(std::memory_order_relaxed);
    while (value > old && !meter.compare_exchange_weak(old, value, std::memory_order_relaxed)) {}
}

struct ProAudio {
    DWORD index = 0;
    HANDLE handle = AvSetMmThreadCharacteristicsW(L"Pro Audio", &index);
    ProAudio() = default;
    ~ProAudio() { if (handle) AvRevertMmThreadCharacteristics(handle); }
    ProAudio(const ProAudio&) = delete;
    ProAudio& operator=(const ProAudio&) = delete;
};

struct Event {
    HANDLE handle = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    Event() = default;
    ~Event() { if (handle) CloseHandle(handle); }
    Event(const Event&) = delete;
    Event& operator=(const Event&) = delete;
};

WAVEFORMATEX stereo() {
    WAVEFORMATEX f{};
    f.wFormatTag = WAVE_FORMAT_IEEE_FLOAT;
    f.nChannels = 2;
    f.nSamplesPerSec = Rate;
    f.wBitsPerSample = 32;
    f.nBlockAlign = 8;
    f.nAvgBytesPerSec = Rate * 8;
    return f;
}

constexpr DWORD Convert = AUDCLNT_STREAMFLAGS_EVENTCALLBACK | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;

HRESULT open_device(const wchar_t* id, EDataFlow way, ComPtr<IAudioClient>& client) {
    ComPtr<IMMDeviceEnumerator> all;
    ComPtr<IMMDevice> device;
    ComPtr<IMMEndpoint> end;
    HRESULT hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all));
    if (SUCCEEDED(hr)) hr = all->GetDevice(id, &device);
    if (SUCCEEDED(hr)) hr = device.As(&end);
    EDataFlow found = eAll;
    if (SUCCEEDED(hr)) hr = end->GetDataFlow(&found);
    if (SUCCEEDED(hr) && found != way) hr = E_INVALIDARG;
    if (SUCCEEDED(hr)) hr = device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &client);
    return hr;
}

// Windows answers on a thread of its own, maybe after nobody waits any more: so the event is counted with it.
class Answer : public Microsoft::WRL::RuntimeClass<Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>,
                   Microsoft::WRL::FtmBase, IActivateAudioInterfaceCompletionHandler> {
public:
    Event done;
    IFACEMETHODIMP ActivateCompleted(IActivateAudioInterfaceAsyncOperation*) override {
        SetEvent(done.handle);
        return S_OK;
    }
};

HRESULT open_program(const Slot& s, ComPtr<IAudioClient>& client) {
    AUDIOCLIENT_ACTIVATION_PARAMS wish{};
    wish.ActivationType = AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
    wish.ProcessLoopbackParams.TargetProcessId = s.pid;
    wish.ProcessLoopbackParams.ProcessLoopbackMode = PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
    PROPVARIANT packed{};
    packed.vt = VT_BLOB;
    packed.blob.cbSize = sizeof(wish);
    packed.blob.pBlobData = reinterpret_cast<BYTE*>(&wish);
    auto answer = Microsoft::WRL::Make<Answer>();
    if (!answer || !answer->done.handle) return E_OUTOFMEMORY;
    ComPtr<IActivateAudioInterfaceAsyncOperation> asked;
    HRESULT hr = ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, __uuidof(IAudioClient), &packed, answer.Get(), &asked);
    if (FAILED(hr)) return hr;
    for (int i = 0; WaitForSingleObject(answer->done.handle, 50) != WAIT_OBJECT_0; ++i)
        if (s.stop || i >= 100) return HRESULT_FROM_WIN32(ERROR_TIMEOUT);
    HRESULT result = E_FAIL;
    ComPtr<IUnknown> made;
    hr = asked->GetActivateResult(&result, &made);
    if (SUCCEEDED(hr)) hr = result;
    if (SUCCEEDED(hr)) hr = made.As(&client);
    return hr;
}

// Takes sound in until the line is stopped or its source is gone.
HRESULT capture(Slot& s) {
    ComPtr<IAudioClient> client;
    HRESULT hr = s.from == Program ? open_program(s, client) : open_device(s.source, eCapture, client);
    if (FAILED(hr)) return hr;
    const WAVEFORMATEX format = stereo();
    const DWORD flags = Convert | (s.from == Program ? AUDCLNT_STREAMFLAGS_LOOPBACK : 0);
    hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, flags, s.from == Program ? 200000 : 0, 0, &format, nullptr);
    if (FAILED(hr)) return hr;
    Event ready;
    ComPtr<IAudioCaptureClient> reader;
    if (!ready.handle) return E_OUTOFMEMORY;
    if (FAILED(hr = client->SetEventHandle(ready.handle))) return hr;
    if (FAILED(hr = client->GetService(IID_PPV_ARGS(&reader)))) return hr;
    if (FAILED(hr = client->Start())) return hr;
    uint32_t expected = Starting;
    s.state.compare_exchange_strong(expected, Live);
    ProAudio fast;
    while (!s.stop) {
        WaitForSingleObject(ready.handle, 40);
        UINT32 next = 0;
        while (!s.stop && SUCCEEDED(hr = reader->GetNextPacketSize(&next)) && next) {
            BYTE* bytes = nullptr;
            UINT32 frames = 0;
            DWORD about = 0;
            if (FAILED(hr = reader->GetBuffer(&bytes, &frames, &about, nullptr, nullptr))) break;
            // Without room Blood stands still, and what does not fit is lost either way.
            s.in.put(about & AUDCLNT_BUFFERFLAGS_SILENT ? nullptr : reinterpret_cast<const float*>(bytes), frames * 2);
            if (FAILED(hr = reader->ReleaseBuffer(frames))) break;
        }
        if (FAILED(hr)) break;
        SetEvent(wake());
    }
    client->Stop();
    return FAILED(hr) ? hr : S_OK;
}

// Plays what Blood has made of it.
HRESULT play(Slot& s) {
    ComPtr<IAudioClient> client;
    HRESULT hr = open_device(s.target, eRender, client);
    if (FAILED(hr)) return hr;
    const WAVEFORMATEX format = stereo();
    if (FAILED(hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, Convert, 400000, 0, &format, nullptr))) return hr;
    ComPtr<IAudioRenderClient> writer;
    UINT32 size = 0;
    if (FAILED(hr = client->SetEventHandle(s.play_event))) return hr;
    if (FAILED(hr = client->GetBufferSize(&size))) return hr;
    if (FAILED(hr = client->GetService(IID_PPV_ARGS(&writer)))) return hr;
    if (s.from == Nothing) {
        uint32_t expected = Starting;
        s.state.compare_exchange_strong(expected, Live);
    }
    ProAudio fast;
    bool started = false, cushioned = false;
    while (!s.stop) {
        WaitForSingleObject(s.play_event, started ? 40 : 5);
        UINT32 waiting = 0;
        if (FAILED(hr = client->GetCurrentPadding(&waiting))) break;
        const uint32_t have = s.out.waiting() / 2;
        // Two blocks before it begins, and again after a gap, so that it does not stutter.
        if (!waiting && !have) cushioned = false;
        if (!cushioned && have < 2 * Block) continue;
        cushioned = true;
        const uint32_t frames = have < size - waiting ? have : size - waiting;
        if (!frames) continue;
        BYTE* bytes = nullptr;
        if (FAILED(hr = writer->GetBuffer(frames, &bytes))) break;
        s.out.take(reinterpret_cast<float*>(bytes), frames * 2);
        if (FAILED(hr = writer->ReleaseBuffer(frames, 0))) break;
        if (!started) {
            if (FAILED(hr = client->Start())) break;
            started = true;
        }
    }
    client->Stop();
    return FAILED(hr) ? hr : S_OK;
}

// Gives the place of a line back. The table is locked.
void give_back(Slot& s) {
    s.state = Closing;
    while (s.users.load()) Sleep(0);
    s.state = Free;
}

void fail(Slot& s, HRESULT hr) {
    int32_t none = 0;
    if (FAILED(hr)) s.code.compare_exchange_strong(none, static_cast<int32_t>(hr));
    s.stop = true;
    if (s.play_event) SetEvent(s.play_event);
}

void run(Slot& s) {
    {
        Apartment com;
        std::thread player;
        if (s.plays) player = std::thread([&s] {
            Apartment own;
            fail(s, own.ok() ? play(s) : own.result);
        });
        if (s.from != Nothing) fail(s, com.ok() ? capture(s) : com.result);
        if (player.joinable()) player.join();
    }
    Locked lock;
    s.state = Ended;
    if (s.dropped) give_back(s);
    SetEvent(wake());
}

bool copy(wchar_t (&to)[512], const uint8_t* text, size_t length) {
    const std::wstring from = wide(text, length);
    if (from.size() >= 512) return false;
    wcscpy_s(to, from.c_str());
    return true;
}
}  // namespace

// Makes a line, which stands still until it is started. 0 if there is no place for one.
extern "C" uint64_t bloodtray_sound_line_open(uint32_t from, uint32_t pid, const uint8_t* source, size_t source_length,
    const uint8_t* target, size_t target_length, uint32_t keeps) {
    Locked lock;
    for (uint32_t i = 0; i < Slots; ++i) {
        Slot& s = slots[i];
        if (s.state != Free) continue;
        s.from = static_cast<From>(from);
        s.pid = pid;
        s.plays = target_length != 0;
        s.keeps = keeps != 0;
        if (!copy(s.source, source, source_length) || !copy(s.target, target, target_length)) return 0;
        if (!s.play_event) s.play_event = CreateEventW(nullptr, FALSE, FALSE, nullptr);
        if (!s.play_event || !s.in.make(WaySize) || !s.out.make(WaySize) || (s.keeps && !s.kept.make(KeptSize))) return 0;
        s.stop = false;
        s.dropped = false;
        s.code = 0;
        for (auto& p : s.params) p = 0.0f;
        for (auto& m : s.meters) m = 0.0f;
        // The number fits into a handle that is never 0 and never negative.
        s.turn = (s.turn + 1) & 0x7fffff;
        s.state = Ready;
        return handle_of(i);
    }
    return 0;
}

extern "C" uint32_t bloodtray_sound_line_start(uint64_t handle) {
    Use line(handle);
    uint32_t expected = Ready;
    if (!line || !line->state.compare_exchange_strong(expected, Starting)) return 0;
    Slot* s = line.slot;
    try {
        std::thread([s] { run(*s); }).detach();
    } catch (...) {
        line->code = static_cast<int32_t>(E_OUTOFMEMORY);
        line->state = Ended;
        return 0;
    }
    return 1;
}

// 0 while it starts, 1 while it goes on, 2 once it is over or unknown, or the error of Windows.
extern "C" int32_t bloodtray_sound_line_state(uint64_t handle) {
    Use line(handle);
    if (!line || line->dropped) return 2;
    const int32_t code = line->code;
    if (code < 0) return code;
    const uint32_t state = line->state;
    return state == Live ? 1 : state == Ended ? 2 : 0;
}

// Ends the line. Its handle is worth nothing from now on, and nobody waits for its threads.
extern "C" void bloodtray_sound_line_stop(uint64_t handle) {
    const uint64_t place = handle & 0xff;
    if (!place || place > Slots) return;
    Locked lock;
    Slot& s = slots[place - 1];
    if (s.turn != (handle >> 8) || s.state == Free || s.dropped.exchange(true)) return;
    s.stop = true;
    if (s.play_event) SetEvent(s.play_event);
    if (s.state == Ready || s.state == Ended) give_back(s);
}

// Ends all lines, and waits for their threads for at most this long. How many are left.
extern "C" uint32_t bloodtray_sound_lines_end(uint32_t ms) {
    for (uint32_t i = 0; i < Slots; ++i)
        if (slots[i].state != Free) bloodtray_sound_line_stop(handle_of(i));
    const ULONGLONG begun = GetTickCount64();
    for (;;) {
        uint32_t left = 0;
        for (auto& s : slots) left += s.state != Free;
        if (!left || GetTickCount64() - begun >= ms) return left;
        Sleep(5);
    }
}

// The line at this place, 0 if none goes on there.
extern "C" uint64_t bloodtray_sound_line_at(uint32_t place) {
    if (place >= Slots) return 0;
    const uint32_t state = slots[place].state;
    return (state == Starting || state == Live) && !slots[place].dropped ? handle_of(place) : 0;
}

extern "C" void bloodtray_sound_line_set(uint64_t handle, uint32_t which, float value) {
    Use line(handle);
    if (line && which < Params) line->params[which] = value;
}

extern "C" float bloodtray_sound_line_get(uint64_t handle, uint32_t which) {
    Use line(handle);
    return line && which < Params ? line->params[which].load() : 0.0f;
}

// The highest value since this was last asked.
extern "C" float bloodtray_sound_line_meter(uint64_t handle, uint32_t which) {
    Use line(handle);
    return line && which < Meters ? line->meters[which].exchange(0.0f) : 0.0f;
}

extern "C" void bloodtray_sound_line_raise(uint64_t handle, uint32_t which, float value) {
    Use line(handle);
    if (line && which < Meters) raise(line->meters[which], value);
}

// Waits until something has come in on any line.
extern "C" void bloodtray_sound_line_wait(uint32_t ms) {
    thread_local DWORD index = 0;
    thread_local HANDLE fast = nullptr;
    bool live = false;
    for (auto& s : slots) live = live || s.state == Live || s.state == Starting;
    if (live && !fast) fast = AvSetMmThreadCharacteristicsW(L"Pro Audio", &index);
    if (!live && fast) {
        AvRevertMmThreadCharacteristics(fast);
        fast = nullptr;
    }
    WaitForSingleObject(wake(), ms);
}

// The next block, two samples a frame. 0 if there is no whole one yet.
extern "C" uint32_t bloodtray_sound_line_read(uint64_t handle, float* out, size_t length) {
    Use line(handle);
    if (!line || length > MostWaiting) return 0;
    const uint32_t waiting = line->in.waiting();
    if (waiting > MostWaiting) line->in.skip((waiting - MostWaiting) & ~1u);
    return line->in.take(out, static_cast<uint32_t>(length));
}

extern "C" uint32_t bloodtray_sound_line_write(uint64_t handle, const float* from, size_t length) {
    Use line(handle);
    if (!line || !line->plays || length > WaySize) return 0;
    return line->out.put(from, static_cast<uint32_t>(length));
}

extern "C" uint32_t bloodtray_sound_line_keep(uint64_t handle, const float* from, size_t length) {
    Use line(handle);
    if (!line || !line->keeps || length > KeptSize) return 0;
    return line->kept.put(from, static_cast<uint32_t>(length));
}

// What was kept since the last time, as much as fits. How many samples that are.
extern "C" uint64_t bloodtray_sound_line_kept(uint64_t handle, float* out, size_t length) {
    Use line(handle);
    if (!line || !line->keeps) return 0;
    const uint32_t waiting = line->kept.waiting();
    const uint32_t count = waiting < length ? waiting : static_cast<uint32_t>(length);
    return count && line->kept.take(out, count) ? count : 0;
}
