// Where the main window stands when it comes, and whether BloodTray starts with Windows.

#include <windows.h>
#include <dwmapi.h>

#include <string>
#include <stdint.h>

#include "host.h"

using namespace bloodtray_host;

namespace {

// What `bloodtray_host_prepare` asked for, until the window is there.
bool g_prepared = false;
bool g_placed = false;
bool g_hidden = false;
POINT g_corner{};
HHOOK g_hook = nullptr;

void cloak(HWND window, BOOL on) {
    DwmSetWindowAttribute(window, DWMWA_CLOAK, &on, sizeof on);
}

// The UI library opens its window at a place of its own and shows it at once. A cloaked window is
// there for Windows and for the library, but nobody sees it.
LRESULT CALLBACK cloak_first(int code, WPARAM w, LPARAM l) {
    if (code == HC_ACTION) {
        const CWPSTRUCT& sent = *reinterpret_cast<const CWPSTRUCT*>(l);
        if (sent.message == WM_CREATE && !GetParent(sent.hwnd) &&
            (GetWindowLongPtrW(sent.hwnd, GWL_STYLE) & WS_CAPTION) == WS_CAPTION) {
            cloak(sent.hwnd, TRUE);
        }
    }
    return CallNextHookEx(nullptr, code, w, l);
}

void unhook() {
    if (g_hook) UnhookWindowsHookEx(g_hook);
    g_hook = nullptr;
}

}  // namespace

namespace bloodtray_host {

// Puts the window that has come where it is to be, and lets it be seen.
void settle(HWND window) {
    unhook();
    if (!g_prepared) return;
    g_prepared = false;
    RECT at{};
    if (g_placed && GetWindowRect(window, &at)) {
        RECT wanted{g_corner.x, g_corner.y, g_corner.x + at.right - at.left, g_corner.y + at.bottom - at.top};
        // A screen can be gone since the last time. What counts is that the title can be reached.
        RECT title{wanted.left, wanted.top, wanted.right, wanted.top + 32};
        MONITORINFO screen{};
        screen.cbSize = sizeof screen;
        HMONITOR monitor = MonitorFromRect(&title, MONITOR_DEFAULTTONULL);
        if (monitor && GetMonitorInfoW(monitor, &screen)) {
            const RECT& work = screen.rcWork;
            LONG x = wanted.left, y = wanted.top;
            if (x > work.right - 120) x = work.right - 120;
            if (wanted.right < work.left + 120) x = work.left + 120 - (at.right - at.left);
            if (y < work.top) y = work.top;
            if (y > work.bottom - 48) y = work.bottom - 48;
            SetWindowPos(window, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
        }
    }
    if (g_hidden) ShowWindow(window, SW_HIDE);
    cloak(window, FALSE);
}

}  // namespace bloodtray_host

// Before the window opens: `flags` 1 says that `x` and `y` are where its corner was last, and 2 that
// it is to stay hidden.
extern "C" void bloodtray_host_prepare(int32_t x, int32_t y, uint32_t flags) {
    g_prepared = true;
    g_placed = (flags & 1) != 0;
    g_hidden = (flags & 2) != 0;
    g_corner = POINT{x, y};
    if (!g_hook) g_hook = SetWindowsHookExW(WH_CALLWNDPROC, cloak_first, nullptr, GetCurrentThreadId());
}

// The corner of the main window, x above y, while it is neither maximized, minimized nor hidden.
// Else, and before adopt(), the least number for both, where no window is.
extern "C" uint64_t bloodtray_host_corner(void) {
    RECT at{};
    HWND window = main_window();
    if (!window || !IsWindowVisible(window) || IsIconic(window) || IsZoomed(window) ||
        !(GetWindowLongPtrW(window, GWL_STYLE) & WS_CAPTION) || !GetWindowRect(window, &at)) {
        return 0x8000000080000000ull;
    }
    return static_cast<uint64_t>(static_cast<uint32_t>(at.left)) << 32 | static_cast<uint32_t>(at.top);
}

// The command line under the value "BloodTray" of the user's registry key `key`. Its length, 0 if there
// is none.
extern "C" uint64_t bloodtray_host_autostart(const uint8_t* key, size_t key_len, uint8_t* out, size_t cap) {
    try {
        wchar_t text[2048];
        DWORD size = sizeof text;
        if (RegGetValueW(HKEY_CURRENT_USER, to_utf16(key, key_len).c_str(), L"BloodTray", RRF_RT_REG_SZ, nullptr,
                         text, &size) != ERROR_SUCCESS) {
            return 0;
        }
        std::string line = to_utf8(text);
        if (line.size() > cap) return 0;
        for (size_t i = 0; i < line.size(); ++i) out[i] = static_cast<uint8_t>(line[i]);
        return line.size();
    } catch (...) {
        return 0;
    }
}

// Writes that value, or takes it away if `line` is empty. 1 if it is so now.
extern "C" uint32_t bloodtray_host_set_autostart(const uint8_t* key, size_t key_len, const uint8_t* line, size_t line_len) {
    try {
        std::wstring path = to_utf16(key, key_len);
        if (line_len == 0) {
            LSTATUS gone = RegDeleteKeyValueW(HKEY_CURRENT_USER, path.c_str(), L"BloodTray");
            return gone == ERROR_SUCCESS || gone == ERROR_FILE_NOT_FOUND;
        }
        std::wstring text = to_utf16(line, line_len);
        return RegSetKeyValueW(HKEY_CURRENT_USER, path.c_str(), L"BloodTray", REG_SZ, text.c_str(),
                               static_cast<DWORD>((text.size() + 1) * sizeof(wchar_t))) == ERROR_SUCCESS;
    } catch (...) {
        return 0;
    }
}
