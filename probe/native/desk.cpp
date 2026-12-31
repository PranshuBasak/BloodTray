// A window of the trial's own for what works on the screen: it is looked at, covered, read and clicked, so that
// nothing of another program is.
#include <windows.h>

#include <atomic>
#include <stdint.h>
#include <string>
#include <thread>

namespace {

constexpr int kWidth = 520, kHeight = 160;
HWND g_window = nullptr;
std::thread g_thread;
std::atomic<uint32_t> g_clicks[3];
POINT g_pointer;

LRESULT CALLBACK proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    switch (message) {
        case WM_PAINT: {
            PAINTSTRUCT paint;
            HDC dc = BeginPaint(window, &paint);
            RECT all;
            GetClientRect(window, &all);
            HBRUSH ground = CreateSolidBrush(RGB(250, 250, 250));
            FillRect(dc, &all, ground);
            DeleteObject(ground);
            HFONT font = CreateFontW(-40, 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Segoe UI");
            HGDIOBJ old = SelectObject(dc, font);
            SetBkMode(dc, TRANSPARENT);
            SetTextColor(dc, RGB(20, 20, 30));
            DrawTextW(dc, L"Order 12345 is ready", -1, &all, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            SelectObject(dc, old);
            DeleteObject(font);
            EndPaint(window, &paint);
            return 0;
        }
        case WM_LBUTTONDOWN: ++g_clicks[0]; return 0;
        case WM_MBUTTONDOWN: ++g_clicks[1]; return 0;
        case WM_RBUTTONDOWN: ++g_clicks[2]; return 0;
        case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
        case WM_CLOSE: DestroyWindow(window); return 0;
        case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

void run(HANDLE ready) {
    SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    WNDCLASSW kind{};
    kind.lpfnWndProc = proc;
    kind.hInstance = GetModuleHandleW(nullptr);
    kind.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    kind.lpszClassName = L"BloodTrayDeskTrial";
    RegisterClassW(&kind);
    RECT work;
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    g_window = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, kind.lpszClassName, L"BloodTray trial", WS_POPUP, work.right - kWidth - 40,
                               work.bottom - kHeight - 40, kWidth, kHeight, nullptr, nullptr, kind.hInstance, nullptr);
    if (g_window) {
        ShowWindow(g_window, SW_SHOWNOACTIVATE);
        UpdateWindow(g_window);
    }
    SetEvent(ready);
    MSG message;
    while (g_window && GetMessageW(&message, nullptr, 0, 0) > 0) DispatchMessageW(&message);
}

}  // namespace

// Opens the window. Its left, top, width and height go to `at`. False if it cannot be seen whole, as when the
// PC is locked: then nothing is to be tried.
extern "C" uint32_t bloodtray_probe_desk_open(int32_t* at, size_t len) {
    if (len < 4) return 0;
    SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    HANDLE ready = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_thread = std::thread(run, ready);
    WaitForSingleObject(ready, 5000);
    CloseHandle(ready);
    Sleep(300);
    GetCursorPos(&g_pointer);
    RECT r;
    if (!g_window || !GetWindowRect(g_window, &r)) return 0;
    at[0] = r.left, at[1] = r.top, at[2] = r.right - r.left, at[3] = r.bottom - r.top;
    return 1;
}

// Whether every part of the window is on top at its place.
extern "C" uint32_t bloodtray_probe_desk_on_top() {
    RECT r;
    if (!g_window || !GetWindowRect(g_window, &r)) return 0;
    for (int y = r.top; y < r.bottom; y += 10) {
        for (int x = r.left; x < r.right; x += 10) {
            if (WindowFromPoint({x, y}) != g_window) return 0;
        }
    }
    return 1;
}

extern "C" uint32_t bloodtray_probe_desk_clicks(uint32_t button) { return button < 3 ? g_clicks[button].load() : 0; }

// Puts the pointer back where it was, and closes the window.
extern "C" void bloodtray_probe_desk_close() {
    SetCursorPos(g_pointer.x, g_pointer.y);
    if (g_window) PostMessageW(g_window, WM_CLOSE, 0, 0);
    if (g_thread.joinable()) g_thread.join();
}

// After a moment, sends the picker what a mouse or a key would: a drag from one point of its window to another,
// or for a `key` only that.
extern "C" void bloodtray_probe_desk_answer(uint32_t key, int32_t x0, int32_t y0, int32_t x1, int32_t y1) {
    std::thread([=] {
        for (int i = 0; i < 300; ++i) {
            Sleep(10);
            HWND picker = FindWindowW(L"BloodTrayDeskPicker", nullptr);
            DWORD process = 0;
            if (picker) GetWindowThreadProcessId(picker, &process);
            if (!picker || process != GetCurrentProcessId()) continue;
            Sleep(60);
            if (key) {
                PostMessageW(picker, WM_KEYDOWN, key, 0);
                return;
            }
            PostMessageW(picker, WM_MOUSEMOVE, 0, MAKELPARAM(x0, y0));
            PostMessageW(picker, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(x0, y0));
            PostMessageW(picker, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(x1, y1));
            PostMessageW(picker, WM_LBUTTONUP, 0, MAKELPARAM(x1, y1));
            return;
        }
    }).detach();
}

// Says to the watches of this process that the displays are to be given back, as the keys would.
extern "C" uint32_t bloodtray_probe_desk_give_back() {
    HANDLE back = OpenEventW(EVENT_MODIFY_STATE, FALSE, (L"Local\\BloodTrayDisplayBack-" + std::to_wstring(GetCurrentProcessId())).c_str());
    if (!back) return 0;
    SetEvent(back);
    CloseHandle(back);
    return 1;
}

// Ends this process as a crash would.
extern "C" void bloodtray_probe_desk_die() { TerminateProcess(GetCurrentProcess(), 99); }
