// What Windows does for the area "desk". This file has the thread with the small windows over the screen:
// lines of text, the cover that hides the screen from captures, and the hotkeys. No C++ exception may leave
// an exported function or a window procedure.
#include "desk.h"

#include <shellscalingapi.h>

#include <atomic>
#include <deque>
#include <memory>
#include <mutex>
#include <thread>

using namespace bloodtray_desk;

namespace bloodtray_desk {

std::wstring wide(const uint8_t* text, size_t len) {
    if (len == 0) return std::wstring();
    const char* chars = reinterpret_cast<const char*>(text);
    int n = MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), nullptr, 0);
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), out.data(), n);
    return out;
}

std::string narrow(const std::wstring& text) {
    if (text.empty()) return std::string();
    int n = WideCharToMultiByte(CP_UTF8, 0, text.data(), static_cast<int>(text.size()), nullptr, 0, nullptr, nullptr);
    std::string out(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, text.data(), static_cast<int>(text.size()), out.data(), n, nullptr, nullptr);
    return out;
}

size_t give(const std::string& answer, uint8_t* out, size_t room) {
    if (!answer.empty() && answer.size() <= room) memcpy(out, answer.data(), answer.size());
    return answer.size();
}

UINT dots_of(HMONITOR monitor) {
    UINT x = USER_DEFAULT_SCREEN_DPI, y = USER_DEFAULT_SCREEN_DPI;
    if (FAILED(GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &x, &y)) || x == 0) return USER_DEFAULT_SCREEN_DPI;
    return x;
}

HFONT screen_font(int size) {
    return CreateFontW(-size, 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
}

}  // namespace bloodtray_desk

namespace {

constexpr wchar_t kStageClass[] = L"BloodTrayDeskStage";
constexpr wchar_t kLineClass[] = L"BloodTrayDeskLine";
constexpr wchar_t kCoverClass[] = L"BloodTrayDeskCover";
constexpr UINT kWorkMessage = WM_APP + 1;
constexpr DWORD kStageMs = 5000;
constexpr int kCoverKey = 1;
// The colour through which the user sees the screen. It is on no other pixel of the cover.
constexpr COLORREF kHole = 0x00030201;

struct Work {
    std::function<void()> run;
    HANDLE done = nullptr;
    bool fine = false;
    ~Work() {
        if (done) CloseHandle(done);
    }
};

std::mutex g_mutex;  // Guards the four below.
bool g_over = false;  // The app ends: nothing more is shown.
std::deque<std::shared_ptr<Work>> g_work;
std::thread* g_thread = nullptr;
HWND g_stage = nullptr;

std::atomic<bool> g_covered{false};
std::atomic<uint32_t> g_pressed{0};  // One bit for each hotkey that was pressed.
std::atomic<DWORD> g_asker{0};       // The thread that asks for them, which is woken for each.

// Only the stage thread touches these.
struct Line {
    HWND window = nullptr;
    std::wstring words;
    int style = 0;
    int x = 0, y = 0, w = 0, h = 0;
};
Line g_lines[3];  // Captions, a notice, the hint beside the pointer.
HWND g_cover = nullptr;

struct Look {
    COLORREF ground;
    COLORREF ink;
    int size;  // Of the letters.
    bool many;  // Lines.
};

Look look_of(int style) {
    switch (style) {
        case 0: return {0x00131010, 0x00ffffff, 21, true};
        case 3: return {0x005d49e0, 0x00ffffff, 16, false};  // A point was added.
        default: return {0x00131010, 0x00ffffff, 16, false};
    }
}

LRESULT CALLBACK line_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == WM_ERASEBKGND) return 1;
    if (message != WM_PAINT) return DefWindowProcW(window, message, w, l);
    PAINTSTRUCT paint;
    HDC dc = BeginPaint(window, &paint);
    const Line* line = nullptr;
    for (const Line& one : g_lines) {
        if (one.window == window) line = &one;
    }
    if (line) {
        Look look = look_of(line->style);
        int dots = static_cast<int>(GetDpiForWindow(window));
        RECT area;
        GetClientRect(window, &area);
        HBRUSH ground = CreateSolidBrush(look.ground);
        FillRect(dc, &area, ground);
        DeleteObject(ground);
        HFONT font = screen_font(MulDiv(look.size, dots, 96));
        HGDIOBJ old = SelectObject(dc, font);
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, look.ink);
        InflateRect(&area, -MulDiv(10, dots, 96), -MulDiv(6, dots, 96));
        UINT flags = DT_NOPREFIX | DT_CENTER | (look.many ? DT_WORDBREAK | DT_END_ELLIPSIS : DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS);
        DrawTextW(dc, line->words.c_str(), static_cast<int>(line->words.size()), &area, flags);
        SelectObject(dc, old);
        DeleteObject(font);
    }
    EndPaint(window, &paint);
    return 0;
}

// Shows `words` at this place. The window never takes the keyboard, a click, or part in a capture.
void show_line(Line& line, const std::wstring& words, int style, int x, int y, int w, int h) {
    if (words.empty()) {
        if (line.window) DestroyWindow(line.window);
        line = Line();
        return;
    }
    if (!line.window) {
        line.window = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_TOPMOST | WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT, kLineClass,
                                      nullptr, WS_POPUP, x, y, w, h, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
        if (!line.window) return;
        SetLayeredWindowAttributes(line.window, 0, 235, LWA_ALPHA);
        SetWindowDisplayAffinity(line.window, WDA_EXCLUDEFROMCAPTURE);
    }
    bool same = line.words == words && line.style == style;
    bool there = line.x == x && line.y == y && line.w == w && line.h == h;
    if (same && there) return;
    line.words = words;
    line.style = style;
    line.x = x, line.y = y, line.w = w, line.h = h;
    SetWindowPos(line.window, HWND_TOPMOST, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    if (!same) InvalidateRect(line.window, nullptr, FALSE);
    UpdateWindow(line.window);
}

MONITORINFO monitor_at(POINT at, UINT* dots) {
    HMONITOR monitor = MonitorFromPoint(at, MONITOR_DEFAULTTONEAREST);
    MONITORINFO info{};
    info.cbSize = sizeof info;
    GetMonitorInfoW(monitor, &info);
    *dots = dots_of(monitor);
    return info;
}

void show_banner(const std::wstring& words, int slot, POINT at, bool top) {
    UINT dots;
    RECT r = monitor_at(at, &dots).rcMonitor;
    auto px = [&](int n) { return MulDiv(n, static_cast<int>(dots), 96); };
    int w = r.right - r.left - px(32);
    int most = px(slot == 0 ? 800 : 440);
    if (w > most) w = most;
    int h = px(slot == 0 ? 92 : 36);
    int y = top ? r.top + px(slot == 0 ? 62 : 16) : r.bottom - h - px(56);
    show_line(g_lines[slot], words, slot, (r.left + r.right - w) / 2, y, w, h);
}

void show_hint(const std::wstring& words, POINT at, bool bright) {
    UINT dots;
    RECT r = monitor_at(at, &dots).rcMonitor;
    auto px = [&](int n) { return MulDiv(n, static_cast<int>(dots), 96); };
    int w = px(390), h = px(38);
    int x = at.x + px(18);
    if (x > r.right - w) x = r.right - w;
    if (x < r.left) x = r.left;
    int y = at.y + px(24);
    if (y + h > r.bottom) y = at.y - px(16) - h;
    show_line(g_lines[2], words, bright ? 3 : 2, x, y, w, h);
}

LRESULT CALLBACK cover_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    switch (message) {
        case WM_ERASEBKGND:
            return 1;
        case WM_PAINT: {
            PAINTSTRUCT paint;
            HDC dc = BeginPaint(window, &paint);
            HBRUSH hole = CreateSolidBrush(kHole);
            FillRect(dc, &paint.rcPaint, hole);
            DeleteObject(hole);
            EndPaint(window, &paint);
            return 0;
        }
        case WM_DISPLAYCHANGE:
            // Set for a part of the screen only by the trial, which has no other monitors come.
            if (GetWindowLongPtrW(window, GWLP_USERDATA) == 0) {
                SetWindowPos(window, HWND_TOPMOST, GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN),
                             GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN), SWP_NOACTIVATE);
            }
            return 0;
        case WM_HOTKEY:
            DestroyWindow(window);
            return 0;
        case WM_DESTROY:
            UnregisterHotKey(window, kCoverKey);
            g_cover = nullptr;
            g_covered = false;
            return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

// Covers this part of the screen, or all of it if `part` has no size. 0 if it is up, 1 if there is no
// window, 2 if Windows does not hide it from captures.
uint32_t raise_cover(RECT part) {
    if (g_cover) return 0;
    bool whole = part.right <= part.left || part.bottom <= part.top;
    int x = whole ? GetSystemMetrics(SM_XVIRTUALSCREEN) : part.left;
    int y = whole ? GetSystemMetrics(SM_YVIRTUALSCREEN) : part.top;
    int w = whole ? GetSystemMetrics(SM_CXVIRTUALSCREEN) : part.right - part.left;
    int h = whole ? GetSystemMetrics(SM_CYVIRTUALSCREEN) : part.bottom - part.top;
    HWND window = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, kCoverClass, nullptr, WS_POPUP, x, y, w, h,
                                  nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
    if (!window) return 1;
    SetWindowLongPtrW(window, GWLP_USERDATA, whole ? 0 : 1);
    // Windows refuses this for a window that is layered already, so the layers come after it.
    if (!SetWindowDisplayAffinity(window, WDA_MONITOR)) {
        DestroyWindow(window);
        return 2;
    }
    SetWindowLongPtrW(window, GWL_EXSTYLE, GetWindowLongPtrW(window, GWL_EXSTYLE) | WS_EX_LAYERED | WS_EX_TRANSPARENT);
    SetLayeredWindowAttributes(window, kHole, 0, LWA_COLORKEY);
    SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    // It never has the keyboard, so its key has to be one of the whole system.
    if (whole) RegisterHotKey(window, kCoverKey, MOD_NOREPEAT, VK_F6);
    UpdateWindow(window);
    g_cover = window;
    g_covered = true;
    return 0;
}

LRESULT CALLBACK stage_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == WM_HOTKEY && w < 32) {
        g_pressed |= 1u << w;
        if (DWORD asker = g_asker) PostThreadMessageW(asker, WM_NULL, 0, 0);
        return 0;
    }
    if (message != kWorkMessage) return DefWindowProcW(window, message, w, l);
    for (;;) {
        std::shared_ptr<Work> next;
        {
            std::lock_guard<std::mutex> lock(g_mutex);
            if (g_work.empty()) return 0;
            next = g_work.front();
            g_work.pop_front();
        }
        try {
            next->run();
            next->fine = true;
        } catch (...) {
        }
        if (next->done) SetEvent(next->done);
    }
}

void run_stage(HANDLE ready) {
    // The lines and the cover are placed in the dots of the screens, whatever the program is.
    SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    HINSTANCE instance = GetModuleHandleW(nullptr);
    WNDCLASSW kind{};
    kind.hInstance = instance;
    kind.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    kind.lpfnWndProc = stage_proc;
    kind.lpszClassName = kStageClass;
    RegisterClassW(&kind);
    kind.lpfnWndProc = line_proc;
    kind.lpszClassName = kLineClass;
    RegisterClassW(&kind);
    kind.lpfnWndProc = cover_proc;
    kind.lpszClassName = kCoverClass;
    RegisterClassW(&kind);
    g_stage = CreateWindowExW(0, kStageClass, nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, instance, nullptr);
    bool up = g_stage != nullptr;
    SetEvent(ready);
    if (!up) return;
    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    for (Line& line : g_lines) {
        if (line.window) DestroyWindow(line.window);
        line = Line();
    }
    if (g_cover) DestroyWindow(g_cover);
    DestroyWindow(g_stage);
}

}  // namespace

namespace bloodtray_desk {

bool on_stage(std::function<void()> work, bool wait) {
    auto item = std::make_shared<Work>();
    item->run = std::move(work);
    if (wait) item->done = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        if (g_over) return false;
        if (!g_thread) {
            HANDLE ready = CreateEventW(nullptr, TRUE, FALSE, nullptr);
            if (!ready) return false;
            g_thread = new std::thread(run_stage, ready);
            WaitForSingleObject(ready, INFINITE);
            CloseHandle(ready);
            if (!g_stage) {
                g_thread->join();
                delete g_thread;
                g_thread = nullptr;
                return false;
            }
        }
        g_work.push_back(item);
        PostMessageW(g_stage, kWorkMessage, 0, 0);
    }
    if (!wait) return true;
    // What the work refers to has to outlive a wait that ran out, so it only takes copies.
    return item->done && WaitForSingleObject(item->done, kStageMs) == WAIT_OBJECT_0 && item->fine;
}

}  // namespace bloodtray_desk

extern "C" uint32_t bloodtray_desk_ready() {
    return 1;
}

// Shows a line of text on the monitor with the point `x`, `y`: in slot 0 captions, in slot 1 a notice.
extern "C" void bloodtray_desk_banner(const uint8_t* text, size_t len, uint32_t slot, int32_t x, int32_t y, uint32_t top) {
    try {
        std::wstring words = wide(text, len);
        int place = slot == 0 ? 0 : 1;
        POINT at{x, y};
        bool high = top != 0;
        on_stage([=] { show_banner(words, place, at, high); }, false);
    } catch (...) {
    }
}

extern "C" void bloodtray_desk_hint(const uint8_t* text, size_t len, int32_t x, int32_t y, uint32_t bright) {
    try {
        std::wstring words = wide(text, len);
        POINT at{x, y};
        bool lit = bright != 0;
        on_stage([=] { show_hint(words, at, lit); }, false);
    } catch (...) {
    }
}

// Puts the cover over the screen, or over a part of it if that has a size.
extern "C" uint32_t bloodtray_desk_cover(int32_t x, int32_t y, int32_t w, int32_t h) {
    try {
        auto result = std::make_shared<std::atomic<uint32_t>>(1);
        RECT part{x, y, x + w, y + h};
        bool ran = on_stage([=] { *result = raise_cover(part); }, true);
        return ran ? result->load() : 1;
    } catch (...) {
        return 1;
    }
}

extern "C" void bloodtray_desk_uncover() {
    if (!g_covered) return;
    try {
        on_stage([] {
            if (g_cover) DestroyWindow(g_cover);
        }, true);
    } catch (...) {
    }
}

extern "C" uint32_t bloodtray_desk_covered() {
    return g_covered ? 1 : 0;
}

// Makes the keys a hotkey of the whole system, in the place of the one with this number, below 32. None if
// `vk` is 0. False if another program has them.
extern "C" uint32_t bloodtray_desk_hotkey(uint32_t id, uint32_t mods, uint32_t vk) {
    if (id >= 32) return 0;
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        if (!g_thread && vk == 0) return 1;
    }
    try {
        auto result = std::make_shared<std::atomic<uint32_t>>(0);
        on_stage([=] {
            UnregisterHotKey(g_stage, static_cast<int>(id));
            g_pressed &= ~(1u << id);
            *result = vk == 0 || RegisterHotKey(g_stage, static_cast<int>(id), mods | MOD_NOREPEAT, vk) ? 1 : 0;
        }, true);
        return *result;
    } catch (...) {
        return 0;
    }
}

// The hotkeys that were pressed since the last call, a bit for each.
extern "C" uint32_t bloodtray_desk_pressed() {
    g_asker = GetCurrentThreadId();
    return g_pressed.exchange(0);
}

// Takes everything off the screen and ends the thread, for good.
extern "C" void bloodtray_desk_close() {
    std::thread* thread = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        g_over = true;
        std::swap(thread, g_thread);
        if (thread) PostThreadMessageW(GetThreadId(thread->native_handle()), WM_QUIT, 0, 0);
    }
    if (!thread) return;
    thread->join();
    delete thread;
    g_stage = nullptr;
}
