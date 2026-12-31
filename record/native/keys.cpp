// Shortcuts, the sounds that say something began or ended, and choosing a part of a monitor.
//
// Shortcuts with a function key are Windows' own hotkeys. Others, such as Ctrl+E+Mouse4, are looked for every
// 9 ms while there is one, and the program in front gets its keys all the same: a game must not lose them.
#include "capture.h"

#include <mmsystem.h>
#include <windowsx.h>

#include <algorithm>
#include <atomic>
#include <cmath>
#include <mutex>
#include <thread>

namespace bloodtray_record {
namespace {

struct Chord {
    uint32_t action = 0, mods = 0;  // Of `mods`, Ctrl is 1, Alt 2, Shift 4 and Windows 8.
    std::vector<uint32_t> keys;     // Virtual keys, those of the mouse among them.
    bool hotkey = false;
};

constexpr uint32_t ACTIONS = 8;
constexpr uint32_t CLIP = 2;  // The action that also takes Ctrl and Shift too many, as a player holds them.
constexpr UINT SET = WM_APP + 1;
constexpr int64_t CANCELLED = -1;

bool allows(uint32_t action, uint32_t wanted, uint32_t held) {
    return held == wanted || (action == CLIP && (held & wanted) == wanted && !(held & ~wanted & ~5u));
}

// The action that has just been pressed, or 0 for none, else its number plus one. Of several, the one with
// the most keys. `was` keeps which are held.
uint32_t pressed(const std::vector<Chord>& chords, uint32_t mods, const std::vector<uint32_t>& down, bool (&was)[ACTIONS], bool armed) {
    uint32_t best = 0;
    size_t most = 0;
    for (auto& c : chords) {
        if (c.hotkey || c.action >= ACTIONS) continue;
        const bool on = c.keys.empty() ? mods == c.mods
            : std::all_of(c.keys.begin(), c.keys.end(), [&](uint32_t k) { return std::find(down.begin(), down.end(), k) != down.end(); });
        const size_t rank = c.keys.size() * 8 + size_t(__popcnt(c.mods)) + 1;
        if (armed && on && !was[c.action] && allows(c.action, c.mods, mods) && rank > most) {
            best = c.action + 1;
            most = rank;
        }
        was[c.action] = on;
    }
    return best;
}

bool held(int key) { return GetAsyncKeyState(key) & 0x8000; }
uint32_t held_mods() { return uint32_t(held(VK_CONTROL)) | held(VK_MENU) << 1 | held(VK_SHIFT) << 2 | (held(VK_LWIN) || held(VK_RWIN)) << 3; }
bool is_mod(int k) { return k == VK_CONTROL || k == VK_MENU || k == VK_SHIFT || k == VK_LWIN || k == VK_RWIN || (k >= VK_LSHIFT && k <= VK_RMENU); }
bool ours_in_front() {
    DWORD pid = 0;
    GetWindowThreadProcessId(GetForegroundWindow(), &pid);
    return pid == GetCurrentProcessId();
}

struct Keys {
    std::thread thread;
    std::atomic<HWND> window{nullptr};
    std::mutex mutex;
    std::vector<Chord> chords;
    std::vector<uint32_t> events;
    std::atomic<bool> listening{false};
    // The thread that asks what was pressed, which is woken for each.
    std::atomic<DWORD> asker{0};
    int64_t heard = 0;

    static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) {
        auto k = reinterpret_cast<Keys*>(GetWindowLongPtrW(w, GWLP_USERDATA));
        if (k && m == WM_HOTKEY) { k->fire(uint32_t(a) + 1); return 0; }
        if (k && m == SET) return k->take(w, *reinterpret_cast<std::vector<Chord>*>(b));
        return DefWindowProcW(w, m, a, b);
    }
    void fire(uint32_t event) {
        std::lock_guard lock(mutex);
        if (events.size() < 32) events.push_back(event);
        if (DWORD t = asker) PostThreadMessageW(t, WM_NULL, 0, 0);
    }
    // The actions whose keys Windows refused, a bit for each.
    LRESULT take(HWND w, const std::vector<Chord>& wanted) {
        LRESULT refused = 0;
        for (uint32_t i = 0; i < ACTIONS; i++) UnregisterHotKey(w, int(i));
        for (auto& c : wanted) {
            if (!c.hotkey || c.action >= ACTIONS || c.keys.empty()) continue;
            const UINT mods = (c.mods & 1 ? MOD_CONTROL : 0) | (c.mods & 2 ? MOD_ALT : 0) | (c.mods & 4 ? MOD_SHIFT : 0) | (c.mods & 8 ? MOD_WIN : 0);
            if (!RegisterHotKey(w, int(c.action), mods | MOD_NOREPEAT, c.keys[0])) refused |= 1LL << c.action;
        }
        std::lock_guard lock(mutex);
        chords = wanted;
        return refused;
    }
    // The next key or button that is pressed while our window is in front, with what is held.
    void hear(std::vector<uint8_t>& before) {
        for (int k = 1; k < 255; k++) {
            const bool on = held(k);
            const bool fresh = on && !before[size_t(k)];
            before[size_t(k)] = on;
            if (!fresh || is_mod(k) || k == VK_CANCEL || !ours_in_front()) continue;
            const uint32_t mods = held_mods();
            // The left button alone presses what is on the page.
            if (k == VK_LBUTTON && !mods) continue;
            std::lock_guard lock(mutex);
            heard = k == VK_ESCAPE && !mods ? CANCELLED : int64_t(mods) << 32 | k;
            listening = false;
            return;
        }
    }
    void run(HANDLE made) {
        WNDCLASSW c{};
        c.lpfnWndProc = proc;
        c.hInstance = GetModuleHandleW(nullptr);
        c.lpszClassName = L"BloodTrayRecordKeys";
        RegisterClassW(&c);
        HWND w = CreateWindowExW(0, c.lpszClassName, nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, c.hInstance, nullptr);
        SetWindowLongPtrW(w, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));
        window = w;
        SetEvent(made);
        bool was[ACTIONS]{}, armed = false, heard_before = false;
        std::vector<uint8_t> before(256);
        for (MSG m;;) {
            std::vector<Chord> watched;
            {
                std::lock_guard lock(mutex);
                for (auto& chord : chords) if (!chord.hotkey) watched.push_back(chord);
            }
            const bool listen = listening;
            const DWORD wait = listen || !watched.empty() ? 9 : INFINITE;
            MsgWaitForMultipleObjects(0, nullptr, FALSE, wait, QS_ALLINPUT);
            while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) {
                if (m.message == WM_QUIT) {
                    DestroyWindow(w);
                    return;
                }
                DispatchMessageW(&m);
            }
            if (listen) {
                // What is held already when it begins does not count.
                if (!heard_before) for (int k = 1; k < 255; k++) before[size_t(k)] = held(k);
                else hear(before);
                heard_before = true;
                armed = false;
                continue;
            }
            heard_before = false;
            if (watched.empty() || ours_in_front()) {
                armed = false;
                continue;
            }
            std::vector<uint32_t> down;
            for (auto& chord : watched) for (uint32_t k : chord.keys) if (held(int(k))) down.push_back(k);
            if (uint32_t event = pressed(watched, held_mods(), down, was, armed)) fire(event);
            armed = true;
        }
    }
    void start() {
        if (thread.joinable()) return;
        HANDLE made = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        thread = std::thread([this, made] { run(made); });
        WaitForSingleObject(made, 5000);
        CloseHandle(made);
    }
    void stop() {
        if (!thread.joinable()) return;
        PostThreadMessageW(GetThreadId(thread.native_handle()), WM_QUIT, 0, 0);
        thread.join();
        window = nullptr;
        std::lock_guard lock(mutex);
        chords.clear();
        events.clear();
    }
};

// Never destroyed: a program that ends without `keys_stop` would wait for the thread for good.
Keys& keys() { static auto k = new Keys; return *k; }

// `n` holds for each shortcut: action, whether it is one of Windows' hotkeys, the held keys, how many keys, the keys.
std::vector<Chord> read_chords(const int64_t* n, uint64_t count) {
    std::vector<Chord> list;
    for (uint64_t i = 0; i + 4 <= count;) {
        Chord c;
        c.action = uint32_t(n[i]);
        c.hotkey = n[i + 1] != 0;
        c.mods = uint32_t(n[i + 2]);
        const uint64_t many = std::min<uint64_t>(uint64_t(n[i + 3]), count - i - 4);
        for (uint64_t k = 0; k < many; k++) c.keys.push_back(uint32_t(n[i + 4 + k]));
        i += 4 + many;
        list.push_back(std::move(c));
    }
    return list;
}

// The cues of QUANT (src/cues.rs): a few notes with a soft beginning, as a file in memory.
std::vector<uint8_t> cue(int kind, int volume) {
    struct Note { float at, hz; };
    static const std::vector<Note> notes[] = {{{0, 523.25f}, {0.083f, 784}}, {{0, 784}, {0.1f, 392}}, {{0, 784}, {0.054f, 1046.5f}, {0.15f, 1318.51f}}};
    const auto& tune = notes[std::clamp(kind, 0, 2)];
    constexpr uint32_t HZ = 24000;
    const uint32_t frames = uint32_t((tune.back().at + 0.24f) * HZ);
    std::vector<uint8_t> w;
    const auto text = [&](const char* s) { w.insert(w.end(), s, s + 4); };
    const auto put = [&](uint32_t v, int size) { for (int i = 0; i < size; i++) w.push_back(uint8_t(v >> 8 * i)); };
    text("RIFF"); put(36 + frames * 2, 4); text("WAVE"); text("fmt "); put(16, 4); put(1, 2); put(1, 2);
    put(HZ, 4); put(HZ * 2, 4); put(2, 2); put(16, 2); text("data"); put(frames * 2, 4);
    for (uint32_t i = 0; i < frames; i++) {
        float sum = 0;
        for (auto& n : tune) {
            const float t = float(i) / HZ - n.at;
            if (t < 0 || t >= 0.24f) continue;
            const float env = std::min(t / 0.006f, 1.f) * std::exp(-17 * t) * std::min((0.24f - t) * 50, 1.f);
            const float p = 6.2831853f * n.hz * t + 0.28f * (1 - std::exp(-42 * t));
            sum += env * (std::sin(p) + 0.16f * std::sin(p * 2.005f) + 0.07f * std::sin(p * 3.01f));
        }
        put(uint32_t(int16_t(sum * 62 * float(volume))), 2);
    }
    return w;
}

constexpr COLORREF HOLE = RGB(1, 2, 3);

// A dark sheet over a monitor, in which a part is drawn with the mouse.
struct Picker {
    RECT place{};
    std::wstring hint;
    bool shown = true;
    std::thread thread;
    std::atomic<HWND> window{nullptr};
    HANDLE made = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    std::atomic<int> state{0};  // 1 once a part is chosen, 2 if none will be.
    POINT from{}, to{};
    bool dragging = false;

    RECT part() const { return {std::min(from.x, to.x), std::min(from.y, to.y), std::max(from.x, to.x), std::max(from.y, to.y)}; }
    void finish(int how) {
        state = how;
        PostQuitMessage(0);
    }
    void move(LPARAM l) {
        to = {std::clamp<LONG>(GET_X_LPARAM(l), 0, place.right - place.left), std::clamp<LONG>(GET_Y_LPARAM(l), 0, place.bottom - place.top)};
    }
    void paint(HWND w) {
        PAINTSTRUCT ps;
        HDC screen = BeginPaint(w, &ps);
        RECT all;
        GetClientRect(w, &all);
        HDC dc = CreateCompatibleDC(screen);
        HBITMAP sheet = CreateCompatibleBitmap(screen, all.right, all.bottom);
        HGDIOBJ old = SelectObject(dc, sheet);
        FillRect(dc, &all, HBRUSH(GetStockObject(BLACK_BRUSH)));
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, RGB(255, 255, 255));
        HFONT font = CreateFontW(-MulDiv(18, GetDpiForWindow(w), 96), 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
        HGDIOBJ before = SelectObject(dc, font);
        RECT text = all;
        text.top = all.bottom / 12;
        std::wstring words = hint;
        if (dragging) {
            RECT r = part(), edge = r;
            InflateRect(&edge, 2, 2);
            HBRUSH red = CreateSolidBrush(RGB(255, 66, 88)), hole = CreateSolidBrush(HOLE);
            FillRect(dc, &edge, red);
            FillRect(dc, &r, hole);
            DeleteObject(red);
            DeleteObject(hole);
            words = std::to_wstring(r.right - r.left) + L" × " + std::to_wstring(r.bottom - r.top);
        }
        DrawTextW(dc, words.c_str(), int(words.size()), &text, DT_CENTER | DT_TOP | DT_SINGLELINE);
        SelectObject(dc, before);
        DeleteObject(font);
        BitBlt(screen, 0, 0, all.right, all.bottom, dc, 0, 0, SRCCOPY);
        SelectObject(dc, old);
        DeleteObject(sheet);
        DeleteDC(dc);
        EndPaint(w, &ps);
    }
    static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM l) {
        auto p = reinterpret_cast<Picker*>(GetWindowLongPtrW(w, GWLP_USERDATA));
        if (!p) return DefWindowProcW(w, m, a, l);
        switch (m) {
            case WM_LBUTTONDOWN:
                p->move(l);
                p->from = p->to;
                p->dragging = true;
                if (p->shown) SetCapture(w);
                return 0;
            case WM_MOUSEMOVE:
                if (p->dragging) {
                    p->move(l);
                    InvalidateRect(w, nullptr, FALSE);
                }
                return 0;
            case WM_LBUTTONUP: {
                if (!p->dragging) return 0;
                p->move(l);
                if (p->shown) ReleaseCapture();
                const RECT r = p->part();
                // A click, or less than an encoder takes, is no part. It can be tried again.
                if (r.right - r.left < 64 || r.bottom - r.top < 64) {
                    p->dragging = false;
                    InvalidateRect(w, nullptr, FALSE);
                } else p->finish(1);
                return 0;
            }
            case WM_RBUTTONUP: p->finish(2); return 0;
            case WM_KEYDOWN: if (a == VK_ESCAPE) p->finish(2); return 0;
            // Another program came to the front.
            case WM_ACTIVATE: if (LOWORD(a) == WA_INACTIVE && p->shown && !p->state) p->finish(2); return 0;
            case WM_CLOSE: case WM_DISPLAYCHANGE: p->finish(2); return 0;
            case WM_ERASEBKGND: return 1;
            case WM_PAINT: p->paint(w); return 0;
        }
        return DefWindowProcW(w, m, a, l);
    }
    void run() {
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        WNDCLASSW c{};
        c.lpfnWndProc = proc;
        c.hInstance = GetModuleHandleW(nullptr);
        c.lpszClassName = L"BloodTrayRecordPicker";
        c.hCursor = LoadCursorW(nullptr, MAKEINTRESOURCEW(32515));
        RegisterClassW(&c);
        HWND w = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW, c.lpszClassName, L"BloodTray", WS_POPUP,
                                 place.left, place.top, place.right - place.left, place.bottom - place.top, nullptr, nullptr, c.hInstance, nullptr);
        if (w) {
            SetWindowLongPtrW(w, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));
            SetLayeredWindowAttributes(w, HOLE, 150, LWA_COLORKEY | LWA_ALPHA);
            if (shown) {
                ShowWindow(w, SW_SHOW);
                SetForegroundWindow(w);
            }
        }
        window = w;
        SetEvent(made);
        MSG m;
        while (w && GetMessageW(&m, nullptr, 0, 0) > 0) DispatchMessageW(&m);
        if (!state) state = 2;
        if (w) DestroyWindow(w);
        window = nullptr;
    }
    ~Picker() {
        if (HWND w = window) PostMessageW(w, WM_CLOSE, 0, 0);
        if (thread.joinable()) thread.join();
        CloseHandle(made);
    }
};

}  // namespace
}  // namespace bloodtray_record

using namespace bloodtray_record;

// Takes these shortcuts in place of the ones before. The actions whose keys Windows refused, a bit for each.
extern "C" uint32_t bloodtray_record_keys(const int64_t* n, uint64_t count) {
    auto& k = keys();
    auto wanted = read_chords(n, count);
    if (wanted.empty() && !k.thread.joinable()) return 0;
    k.start();
    HWND w = k.window;
    return w ? uint32_t(SendMessageW(w, SET, 0, reinterpret_cast<LPARAM>(&wanted))) : ~0u;
}

// The next shortcut pressed: its action plus one, or 0.
extern "C" uint32_t bloodtray_record_keys_next() {
    auto& k = keys();
    k.asker = GetCurrentThreadId();
    std::lock_guard lock(k.mutex);
    if (k.events.empty()) return 0;
    const uint32_t event = k.events.front();
    k.events.erase(k.events.begin());
    return event;
}

// Waits for a key to be pressed in our window, or no more.
extern "C" void bloodtray_record_keys_listen(uint32_t on) {
    auto& k = keys();
    if (on) k.start();
    std::lock_guard lock(k.mutex);
    k.heard = 0;
    k.listening = on != 0;
    // Wakes the thread, which else sleeps for good.
    if (HWND w = k.window) PostMessageW(w, WM_NULL, 0, 0);
}

// What was pressed: the held keys in the upper half and the key in the lower, -1 for Escape, 0 for nothing yet.
extern "C" int64_t bloodtray_record_keys_heard() {
    auto& k = keys();
    std::lock_guard lock(k.mutex);
    const int64_t heard = k.heard;
    k.heard = 0;
    return heard;
}

extern "C" void bloodtray_record_keys_stop() { keys().stop(); }

// For tests: which of the shortcuts `n` goes off when `down` is held with `mods` after nothing was.
extern "C" uint32_t bloodtray_record_try_keys(const int64_t* n, uint64_t count, uint32_t mods, const int64_t* down, uint64_t many) {
    bool was[ACTIONS]{};
    std::vector<uint32_t> held_keys(down, down + many);
    return pressed(read_chords(n, count), mods, held_keys, was, true);
}

// Plays a cue without waiting: 0 began, 1 ended, 2 saved. With `silent`, only says how many bytes it has.
extern "C" uint64_t bloodtray_record_cue(uint32_t kind, uint32_t volume, uint32_t silent) {
    // Windows reads the sound while it plays, so none is ever freed: ten steps of three.
    static std::mutex mutex;
    static std::vector<uint8_t> made[3][11];
    const uint32_t step = std::min(volume, 100u) / 10;
    if (!step || kind > 2) return 0;
    std::lock_guard lock(mutex);
    auto& w = made[kind][step];
    if (w.empty()) w = cue(int(kind), int(step * 10));
    if (!silent) PlaySoundW(reinterpret_cast<LPCWSTR>(w.data()), nullptr, SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
    return w.size();
}

// Lets the user draw a part of the monitor. 0 if that cannot be. With `unseen`, for tests, nothing is shown.
extern "C" uint64_t bloodtray_record_pick_open(uint32_t monitor, const uint8_t* hint, uint64_t hint_len, uint32_t unseen) {
    std::vector<RECT> list;
    // The pixels of the screen, as the recording counts them.
    const auto aware = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR m, HDC, RECT*, LPARAM to) -> BOOL {
        MONITORINFO info{};
        info.cbSize = sizeof(info);
        GetMonitorInfoW(m, &info);
        reinterpret_cast<std::vector<RECT>*>(to)->push_back(info.rcMonitor);
        return TRUE;
    }, reinterpret_cast<LPARAM>(&list));
    if (aware) SetThreadDpiAwarenessContext(aware);
    if (monitor >= list.size()) return 0;
    auto p = new Picker;
    p->place = list[monitor];
    p->hint = wide(hint, hint_len);
    p->shown = !unseen;
    p->thread = std::thread([p] { p->run(); });
    WaitForSingleObject(p->made, 5000);
    return reinterpret_cast<uintptr_t>(p);
}

// 0 while it is open, 1 with left, top, width and height in `out`, 2 if nothing was chosen.
extern "C" uint32_t bloodtray_record_pick_state(uint64_t picker, int64_t* out, uint64_t room) {
    auto p = reinterpret_cast<Picker*>(picker);
    const int state = p->state;
    if (state == 1 && room >= 4) {
        const RECT r = p->part();
        out[0] = r.left;
        out[1] = r.top;
        out[2] = r.right - r.left;
        out[3] = r.bottom - r.top;
    }
    return uint32_t(state);
}

// For tests: a message to the picker's own window.
extern "C" void bloodtray_record_pick_try(uint64_t picker, uint32_t message, uint32_t key, uint32_t x, uint32_t y) {
    if (HWND w = reinterpret_cast<Picker*>(picker)->window) SendMessageW(w, message, key, MAKELPARAM(x, y));
}

extern "C" void bloodtray_record_pick_close(uint64_t picker) { delete reinterpret_cast<Picker*>(picker); }
