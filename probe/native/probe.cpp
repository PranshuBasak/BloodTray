// What only the probe needs: it plays Windows and the user against the shim in host/native. Called
// from the thread that owns the probe's window. None of this is part of the app.

#include <windows.h>
#include <shellapi.h>
#include <shlobj_core.h>

#include <stdint.h>
#include <string.h>

namespace {

// As in host.cpp.
constexpr UINT kTrayMessage = WM_APP + 1;
constexpr UINT kTrayId = 1;
constexpr UINT kMenuHandleMessage = 0x01E1;  // MN_GETHMENU

// The shim's hidden window of this process, not of another copy.
HWND host_window() {
    for (HWND at = nullptr; (at = FindWindowExW(nullptr, at, L"TraylitHost", nullptr)) != nullptr;) {
        DWORD process = 0;
        GetWindowThreadProcessId(at, &process);
        if (process == GetCurrentProcessId()) return at;
    }
    return nullptr;
}

BOOL CALLBACK first_titled(HWND window, LPARAM l) {
    wchar_t title[64];
    GetWindowTextW(window, title, 64);
    if (wcscmp(title, L"Traylit probe") != 0) return TRUE;
    *reinterpret_cast<HWND*>(l) = window;
    return FALSE;
}

HWND main_window() {
    HWND found = nullptr;
    EnumThreadWindows(GetCurrentThreadId(), first_titled, reinterpret_cast<LPARAM>(&found));
    return found;
}

// The window of the menu that the thread of the shim's window is showing.
BOOL CALLBACK first_menu(HWND window, LPARAM l) {
    wchar_t name[16];
    GetClassNameW(window, name, 16);
    if (wcscmp(name, L"#32768") != 0 || !IsWindowVisible(window)) return TRUE;
    *reinterpret_cast<HWND*>(l) = window;
    return FALSE;
}

NOTIFYICONDATAW tray_data() {
    NOTIFYICONDATAW data{};
    data.cbSize = sizeof data;
    data.hWnd = host_window();
    data.uID = kTrayId;
    return data;
}

bool shell_has_icon(HWND window) {
    NOTIFYICONIDENTIFIER icon{};
    icon.cbSize = sizeof icon;
    icon.hWnd = window;
    icon.uID = kTrayId;
    RECT rect{};
    return SUCCEEDED(Shell_NotifyIconGetRect(&icon, &rect));
}

// Whether the shim's window went with its icon still in the tray. True until the window goes.
bool g_icon_left = true;
HHOOK g_destroy_hook = nullptr;

// Runs on the shim's thread. Asking once the window is gone would not do: Explorer drops the icon
// of a dead window whenever it gets round to it.
LRESULT CALLBACK on_sent(int code, WPARAM w, LPARAM l) {
    const CWPSTRUCT* sent = reinterpret_cast<const CWPSTRUCT*>(l);
    if (code == HC_ACTION && sent->message == WM_DESTROY && sent->hwnd == host_window()) {
        g_icon_left = shell_has_icon(sent->hwnd);
    }
    return CallNextHookEx(nullptr, code, w, l);
}

}  // namespace

extern "C" uint32_t traylit_probe_host_exists(void) { return host_window() != nullptr; }

extern "C" uint32_t traylit_probe_tray_present(void) {
    HWND host = host_window();
    return host && shell_has_icon(host);
}

extern "C" void traylit_probe_watch_stop(void) {
    g_icon_left = true;
    g_destroy_hook = SetWindowsHookExW(WH_CALLWNDPROC, on_sent, nullptr,
                                       GetWindowThreadProcessId(host_window(), nullptr));
}

// Whether the icon outlived the window that watch_stop() saw go.
extern "C" uint32_t traylit_probe_icon_left(void) {
    UnhookWindowsHookEx(g_destroy_hook);
    return g_icon_left;
}

// Takes the icon away behind the shim's back and says that Explorer has started again.
extern "C" void traylit_probe_restart_explorer(void) {
    NOTIFYICONDATAW data = tray_data();
    Shell_NotifyIconW(NIM_DELETE, &data);
    PostMessageW(data.hWnd, RegisterWindowMessageW(L"TaskbarCreated"), 0, 0);
}

extern "C" void traylit_probe_press_hotkey(uint32_t id) {
    PostMessageW(host_window(), WM_HOTKEY, id, 0);
}

// Whether nobody has Ctrl+Alt+Shift+F11.
extern "C" uint32_t traylit_probe_keys_free(void) {
    if (!RegisterHotKey(nullptr, 1, MOD_CONTROL | MOD_ALT | MOD_SHIFT, VK_F11)) return 0;
    UnregisterHotKey(nullptr, 1);
    return 1;
}

// What Explorer sends for a left click on the tray icon.
extern "C" void traylit_probe_click_icon(void) {
    PostMessageW(host_window(), kTrayMessage, 0, MAKELPARAM(NIN_SELECT, kTrayId));
}

// What Explorer sends for a right click on the tray icon, with the menu to open above the corner
// where the tray is.
extern "C" void traylit_probe_open_menu(void) {
    RECT area{};
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
    PostMessageW(host_window(), kTrayMessage, MAKEWPARAM(area.right - 1, area.bottom - 1),
                 MAKELPARAM(WM_CONTEXTMENU, kTrayId));
}

// The text of the item `position` of the open menu as UTF-8, or 0 if there is none.
extern "C" uint64_t traylit_probe_menu_label(uint32_t position, uint8_t* out, size_t cap) {
    HWND window = nullptr;
    EnumThreadWindows(GetWindowThreadProcessId(host_window(), nullptr), first_menu,
                      reinterpret_cast<LPARAM>(&window));
    if (!window) return 0;
    HMENU menu = reinterpret_cast<HMENU>(SendMessageW(window, kMenuHandleMessage, 0, 0));
    wchar_t wide[128];
    int n = GetMenuStringW(menu, position, wide, 128, MF_BYPOSITION);
    return WideCharToMultiByte(CP_UTF8, 0, wide, n, reinterpret_cast<char*>(out), static_cast<int>(cap),
                               nullptr, nullptr);
}

// Picks the item `position` of the open menu with the keyboard.
extern "C" void traylit_probe_choose(uint32_t position) {
    HWND host = host_window();
    for (uint32_t i = 0; i <= position; ++i) PostMessageW(host, WM_KEYDOWN, VK_DOWN, 0);
    PostMessageW(host, WM_KEYDOWN, VK_RETURN, 0);
}

extern "C" void traylit_probe_close_menu(void) { SendMessageW(host_window(), WM_CANCELMODE, 0, 0); }

// A right click at a point of the window in logical points.
extern "C" void traylit_probe_right_click(uint32_t x, uint32_t y) {
    HWND window = main_window();
    UINT dpi = GetDpiForWindow(window);
    LPARAM at = MAKELPARAM(MulDiv(x, dpi, 96), MulDiv(y, dpi, 96));
    PostMessageW(window, WM_RBUTTONDOWN, MK_RBUTTON, at);
    PostMessageW(window, WM_RBUTTONUP, 0, at);
}

// A drop of `paths`, one to a line, as Explorer would post it. The window that takes it frees it.
extern "C" void traylit_probe_drop(const uint8_t* paths, size_t len) {
    const char* text = reinterpret_cast<const char*>(paths);
    int n = MultiByteToWideChar(CP_UTF8, 0, text, static_cast<int>(len), nullptr, 0);
    // The list ends with an empty name, so two zeros.
    SIZE_T size = sizeof(DROPFILES) + (static_cast<SIZE_T>(n) + 2) * sizeof(wchar_t);
    HGLOBAL memory = GlobalAlloc(GHND, size);
    if (!memory) return;
    DROPFILES* drop = static_cast<DROPFILES*>(GlobalLock(memory));
    drop->pFiles = sizeof(DROPFILES);
    drop->fWide = TRUE;
    wchar_t* names = reinterpret_cast<wchar_t*>(drop + 1);
    MultiByteToWideChar(CP_UTF8, 0, text, static_cast<int>(len), names, n);
    for (int i = 0; i < n; ++i) {
        if (names[i] == L'\n') names[i] = L'\0';
    }
    GlobalUnlock(memory);
    PostMessageW(main_window(), WM_DROPFILES, reinterpret_cast<WPARAM>(memory), 0);
}

extern "C" uint32_t traylit_probe_window_visible(void) { return IsWindowVisible(main_window()) != 0; }

// Whether the window has the icon it should: the one in assets\icon.ico beside the program if
// there is such a file, else Windows' own.
extern "C" uint32_t traylit_probe_icon_right(void) {
    wchar_t path[1024];
    DWORD n = GetModuleFileNameW(nullptr, path, 1024);
    while (n > 0 && path[n - 1] != L'\\') --n;
    wcscpy_s(path + n, 1024 - n, L"assets\\icon.ico");
    bool has_file = GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES;
    HICON icon = reinterpret_cast<HICON>(SendMessageW(main_window(), WM_GETICON, ICON_BIG, 0));
    return icon && (icon != LoadIconW(nullptr, IDI_APPLICATION)) == has_file;
}
