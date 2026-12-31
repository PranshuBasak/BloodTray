// Only for the tests: a small window and a quiet tone of their own to record, so that no test ever takes a
// picture of the desktop or hears another program. The window turns white, and the tone sounds, for the first
// 200 ms of every fifth second of the recording's clock.
#include "capture.h"
#include "sound.h"

#include <audioclient.h>
#include <mmdeviceapi.h>

#include <atomic>
#include <thread>

namespace bloodtray_record {
namespace {

constexpr long long SECOND = 10000000;

bool lit(long long at) { return at >= 0 && at % (5 * SECOND) < SECOND / 5; }

struct Stage {
    std::thread painter, player;
    std::atomic<bool> live{true};
    std::atomic<HWND> window{nullptr};
    std::atomic<int32_t> sounding{0};
    long long zero;
    int width, height, level;
    HANDLE made = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    // When each flash was really painted, and when Windows was really to mix the tone, in 100 ns. On a busy PC
    // both threads can be late, for which the recorder is not to blame.
    std::atomic<long long> painted[8]{}, sounded[8]{};

    static void note(std::atomic<long long> (&list)[8], long long at) {
        const auto k = at / (5 * SECOND);
        if (at >= 0 && k < 8 && !list[k]) list[k] = at;
    }
    static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) {
        if (m == WM_ERASEBKGND) return 1;
        // Like one that is closed by its user.
        if (m == WM_CLOSE) { DestroyWindow(w); return 0; }
        return DefWindowProcW(w, m, a, b);
    }
    void paint() {
        WNDCLASSW c{};
        c.lpfnWndProc = proc;
        c.hInstance = GetModuleHandleW(nullptr);
        c.lpszClassName = L"BloodTrayRecordStage";
        RegisterClassW(&c);
        // Under all others and never active, so that it is in nobody's way.
        HWND w = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, c.lpszClassName, L"BloodTray test", WS_POPUP, 0, 0, width, height,
                                 nullptr, nullptr, c.hInstance, nullptr);
        SetWindowPos(w, HWND_BOTTOM, 0, 0, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
        window = w;
        SetEvent(made);
        unsigned turn = 0;
        bool was = false;
        while (live) {
            MSG m;
            while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m);
            if (!IsWindow(w)) { Sleep(5); continue; }
            const bool on = lit(ticks() - zero);
            if (on != was || turn++ % 16 == 0) {
                was = on;
                RECT r;
                GetClientRect(w, &r);
                HDC dc = GetDC(w);
                HBRUSH b = CreateSolidBrush(on ? RGB(255, 255, 255) : RGB(20, 40, 60 + turn / 16 % 60));
                FillRect(dc, &r, b);
                DeleteObject(b);
                ReleaseDC(w, dc);
                GdiFlush();
                if (on && turn > 1) note(painted, ticks() - zero);
            }
            Sleep(1);
        }
        if (IsWindow(w)) DestroyWindow(w);
    }
    void play() {
        const bool com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED));
        try {
            ComPtr<IMMDeviceEnumerator> list;
            ComPtr<IMMDevice> device;
            ComPtr<IAudioClient> client;
            ComPtr<IAudioRenderClient> out;
            check(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&list)));
            check(list->GetDefaultAudioEndpoint(eRender, eConsole, &device));
            check(device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &client));
            WAVEFORMATEX f{WAVE_FORMAT_IEEE_FLOAT, 2, RATE, RATE * 8, 8, 32, 0};
            check(client->Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, SECOND / 10, 0, &f, nullptr));
            check(client->GetService(IID_PPV_ARGS(&out)));
            UINT32 room = 0;
            UINT64 sent = 0;
            check(client->GetBufferSize(&room));
            check(client->Start());
            while (live) {
                UINT32 waiting = 0;
                check(client->GetCurrentPadding(&waiting));
                const UINT32 n = std::min<UINT32>(room - waiting, RATE / 100);
                if (waiting < RATE / 25 && n) {
                    // When Windows will mix the next sample. A headset without a wire plays it up to a
                    // quarter of a second later, which no recording of this kind can know.
                    const long long next = ticks() + (long long)waiting * SECOND / RATE - zero;
                    BYTE* to = nullptr;
                    check(out->GetBuffer(n, &to));
                    auto x = reinterpret_cast<float*>(to);
                    for (UINT32 i = 0; i < n; i++) {
                        const float v = lit(next + (long long)i * SECOND / RATE)
                            ? float(level) / 10000 * float(std::sin(double((sent + i) % RATE) * 6.283185307179586 / 48)) : 0;
                        x[i * 2] = x[i * 2 + 1] = v;
                    }
                    check(out->ReleaseBuffer(n, 0));
                    // This thread may have been held up since `next`, until nothing was left to play before it.
                    const long long real = std::max(next, ticks() - zero);
                    for (UINT32 i = 0; i < n; i++) if (lit(next + (long long)i * SECOND / RATE)) {
                        note(sounded, real + (long long)i * SECOND / RATE);
                        break;
                    }
                    sent += n;
                    sounding = 1;
                } else Sleep(2);
            }
            client->Stop();
        } catch (int e) { sounding = e; } catch (...) { sounding = -1; }
        if (com) CoUninitialize();
    }
    ~Stage() {
        live = false;
        if (painter.joinable()) painter.join();
        if (player.joinable()) player.join();
        CloseHandle(made);
    }
};

}  // namespace
}  // namespace bloodtray_record

using namespace bloodtray_record;

// `level` is how loud the tone is, in ten thousandths of the most, 0 for none.
extern "C" uint64_t bloodtray_record_stage_open(int64_t zero, uint32_t width, uint32_t height, uint32_t level) {
    auto s = new Stage;
    s->zero = zero;
    s->width = int(width);
    s->height = int(height);
    s->level = int(level);
    s->painter = std::thread([s] { s->paint(); });
    if (level) s->player = std::thread([s] { s->play(); });
    WaitForSingleObject(s->made, 5000);
    return reinterpret_cast<uintptr_t>(s);
}

extern "C" uint64_t bloodtray_record_stage_window(uint64_t stage) { return reinterpret_cast<uintptr_t>(reinterpret_cast<Stage*>(stage)->window.load()); }

// 0: closes the window. 1: makes it larger. 2: makes it smaller.
extern "C" void bloodtray_record_stage_do(uint64_t stage, uint32_t what) {
    HWND w = reinterpret_cast<Stage*>(stage)->window;
    if (what == 0) SendMessageTimeoutW(w, WM_CLOSE, 0, 0, SMTO_ABORTIFHUNG, 3000, nullptr);
    else SetWindowPos(w, nullptr, 0, 0, what == 1 ? 500 : 200, what == 1 ? 300 : 260, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
}

// When flash number `k` was painted and its tone was mixed, in 100 ns, 0 for not at all.
extern "C" void bloodtray_record_stage_times(uint64_t stage, uint32_t k, int64_t* out, uint64_t room) {
    auto s = reinterpret_cast<Stage*>(stage);
    if (k >= 8 || room < 2) return;
    out[0] = s->painted[k];
    out[1] = s->sounded[k];
}

extern "C" int32_t bloodtray_record_stage_sound(uint64_t stage) { return reinterpret_cast<Stage*>(stage)->sounding; }
extern "C" void bloodtray_record_stage_close(uint64_t stage) { delete reinterpret_cast<Stage*>(stage); }

// Lays packets of 10 ms of a sound card on the clock whose own clock is `ppm` millionths fast, and whose times
// are up to `jitter` samples off, for `seconds`. The furthest any sample was from its place, in samples, after
// the first ten seconds.
extern "C" int64_t bloodtray_record_try_timeline(int64_t ppm, int64_t jitter, int64_t seconds) {
    Timeline line;
    const double fast = 1 + double(ppm) / 1e6;
    std::vector<float> x(960);
    int64_t worst = 0;
    uint32_t seed = 7;
    for (int64_t k = 0; k < seconds * 100; k++) {
        const double at = double(k * 480) / fast;
        seed = seed * 1664525 + 1013904223;
        // Each sample holds the time at which it was made, in seconds.
        for (int i = 0; i < 480; i++) x[size_t(i) * 2] = x[size_t(i) * 2 + 1] = float(std::fmod((at + i / fast) / RATE, 10.0));
        const int64_t off = jitter ? int64_t(seed >> 8) % (2 * jitter + 1) - jitter : 0;
        line.put(x.data(), 480, std::llround(at) + off, false);
        if (k < 1000) continue;
        float got[2]{};
        const int64_t place = line.end() - 240;
        line.mix(got, place, 1, 1);
        const double due = std::fmod(double(place) / RATE, 10.0);
        // Where the times start over, a stretched packet has something between the two.
        if (due < 0.1 || due > 9.9) continue;
        const double away = due - got[0];
        worst = std::max<int64_t>(worst, std::llround(std::fabs(away) * RATE));
    }
    return worst;
}

// The times, in 100 ns of the recording's clock, that Windows gave the last `room` tones it handed to the
// recorder. How many there are.
extern "C" uint64_t bloodtray_record_try_onsets(int64_t* out, uint64_t room) { return process_onsets(out, room); }

// Whether the computer's sound could be listened to. Nothing is: it is never started.
extern "C" int32_t bloodtray_record_try_loopback() { return try_loopback(); }
