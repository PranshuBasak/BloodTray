// What only the probe needs: it plays Windows and the user against the shim in host/native. Called
// from the thread that owns the probe's window. None of this is part of the app.

#include <windows.h>
#include <windowsx.h>
#include <commctrl.h>
#include <exdisp.h>
#include <shellapi.h>
#include <shldisp.h>
#include <shlobj_core.h>

#include <set>
#include <string>
#include <thread>
#include <vector>
#include <stdint.h>
#include <string.h>

namespace {

// As in host.cpp.
constexpr UINT kTrayMessage = WM_APP + 1;
constexpr UINT kTrayId = 1;
constexpr UINT kMenuHandleMessage = 0x01E1;  // MN_GETHMENU

// The shim's hidden window of this process, not of another copy.
HWND host_window() {
    for (HWND at = nullptr; (at = FindWindowExW(nullptr, at, L"BloodTrayHost", nullptr)) != nullptr;) {
        DWORD process = 0;
        GetWindowThreadProcessId(at, &process);
        if (process == GetCurrentProcessId()) return at;
    }
    return nullptr;
}

BOOL CALLBACK first_titled(HWND window, LPARAM l) {
    wchar_t title[64];
    GetWindowTextW(window, title, 64);
    if (wcscmp(title, L"BloodTray probe") != 0) return TRUE;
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

// The picker that the probe's window owns, once it can be seen.
BOOL CALLBACK first_dialog(HWND window, LPARAM l) {
    wchar_t name[16];
    GetClassNameW(window, name, 16);
    if (wcscmp(name, L"#32770") != 0 || !IsWindowVisible(window)) return TRUE;
    if (GetWindow(window, GW_OWNER) != main_window()) return TRUE;
    *reinterpret_cast<HWND*>(l) = window;
    return FALSE;
}

HWND dialog_window() {
    HWND found = nullptr;
    EnumWindows(first_dialog, reinterpret_cast<LPARAM>(&found));
    return found;
}

// The box for a name: 1148 in the file picker, 1152 in the folder picker.
BOOL CALLBACK name_box(HWND window, LPARAM l) {
    wchar_t name[16];
    GetClassNameW(window, name, 16);
    int id = GetDlgCtrlID(window);
    if (wcscmp(name, L"Edit") != 0 || !IsWindowVisible(window) || (id != 1148 && id != 1152)) return TRUE;
    *reinterpret_cast<HWND*>(l) = window;
    return FALSE;
}

std::wstring wide(const uint8_t* text, size_t len) {
    const char* chars = reinterpret_cast<const char*>(text);
    int n = MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), nullptr, 0);
    std::wstring result(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), result.data(), n);
    return result;
}

// Copies `text` out as UTF-8, cut to what fits, and returns the length copied.
uint64_t utf8_out(const std::wstring& text, uint8_t* out, size_t cap) {
    if (text.empty()) return 0;
    return WideCharToMultiByte(CP_UTF8, 0, text.data(), static_cast<int>(text.size()),
                               reinterpret_cast<char*>(out), static_cast<int>(cap), nullptr, nullptr);
}

// The last move the window's own procedure saw, and whether it saw it just before the button rose.
bool g_after_move = false;
LPARAM g_move = 0;
uint32_t g_rises = 0;
uint32_t g_rises_moved = 0;

// Installed before the shim's hook, so it sees what that passes on.
LRESULT CALLBACK spy(HWND window, UINT message, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR) {
    if (message == WM_MOUSEMOVE) {
        g_after_move = true;
        g_move = l;
    } else if (message == WM_RBUTTONUP) {
        ++g_rises;
        if (g_after_move && g_move == l) ++g_rises_moved;
        g_after_move = false;
    }
    return DefSubclassProc(window, message, w, l);
}

std::wstring clipboard_text() {
    std::wstring text;
    if (HANDLE data = GetClipboardData(CF_UNICODETEXT)) {
        if (const wchar_t* chars = static_cast<const wchar_t*>(GlobalLock(data))) {
            text = chars;
            GlobalUnlock(data);
        }
    }
    return text;
}

// A window of this thread's to open the clipboard with.
HWND clipboard_owner() {
    return CreateWindowExW(0, L"STATIC", nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
}

bool open_clipboard_patiently(HWND owner) {
    for (int i = 0; i < 100; ++i) {
        if (OpenClipboard(owner)) return true;
        Sleep(10);
    }
    return false;
}

std::wstring g_saved;
bool g_saved_any = false;
std::thread g_holder;

// Calls `use` for each Explorer window, or tab, that shows the folder `path`.
template <class Use>
void for_folder_windows(const std::wstring& path, Use use) {
    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    IShellWindows* windows = nullptr;
    if (SUCCEEDED(CoCreateInstance(CLSID_ShellWindows, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&windows)))) {
        long count = 0;
        windows->get_Count(&count);
        for (long i = count - 1; i >= 0; --i) {
            VARIANT index{};
            index.vt = VT_I4;
            index.lVal = i;
            IDispatch* dispatch = nullptr;
            if (windows->Item(index, &dispatch) != S_OK || !dispatch) continue;
            IWebBrowser2* browser = nullptr;
            if (SUCCEEDED(dispatch->QueryInterface(IID_PPV_ARGS(&browser)))) {
                IDispatch* document = nullptr;
                IShellFolderViewDual* view = nullptr;
                Folder* folder = nullptr;
                Folder2* folder2 = nullptr;
                FolderItem* self = nullptr;
                BSTR at = nullptr;
                if (SUCCEEDED(browser->get_Document(&document)) && document &&
                    SUCCEEDED(document->QueryInterface(IID_PPV_ARGS(&view))) &&
                    SUCCEEDED(view->get_Folder(&folder)) && folder &&
                    SUCCEEDED(folder->QueryInterface(IID_PPV_ARGS(&folder2))) &&
                    SUCCEEDED(folder2->get_Self(&self)) && self && SUCCEEDED(self->get_Path(&at)) && at &&
                    _wcsicmp(at, path.c_str()) == 0) {
                    use(browser, view);
                }
                if (at) SysFreeString(at);
                if (self) self->Release();
                if (folder2) folder2->Release();
                if (folder) folder->Release();
                if (view) view->Release();
                if (document) document->Release();
                browser->Release();
            }
            dispatch->Release();
        }
        windows->Release();
    }
    CoUninitialize();
}

// The windows that could be seen at bloodtray_probe_mark().
std::set<HWND> g_before;

std::vector<HWND> visible_windows() {
    std::vector<HWND> found;
    EnumWindows(
        [](HWND window, LPARAM l) -> BOOL {
            if (IsWindowVisible(window)) reinterpret_cast<std::vector<HWND>*>(l)->push_back(window);
            return TRUE;
        },
        reinterpret_cast<LPARAM>(&found));
    return found;
}

// The windows that have appeared since the mark and have `name` in their title: the ones that show
// the probe's folder of that name, whichever program they belong to.
std::vector<HWND> windows_showing(const std::wstring& name) {
    std::vector<HWND> found;
    for (HWND window : visible_windows()) {
        wchar_t title[1024] = {};
        InternalGetWindowText(window, title, 1024);
        if (!g_before.count(window) && std::wstring(title).find(name) != std::wstring::npos) found.push_back(window);
    }
    return found;
}

}  // namespace

extern "C" void bloodtray_probe_mark(void) {
    std::vector<HWND> now = visible_windows();
    g_before = std::set<HWND>(now.begin(), now.end());
}

extern "C" uint32_t bloodtray_probe_shown(const uint8_t* name, size_t len) {
    return static_cast<uint32_t>(windows_showing(wide(name, len)).size());
}

// The file name of the program whose window shows `name`.
extern "C" uint64_t bloodtray_probe_shown_by(const uint8_t* name, size_t len, uint8_t* out, size_t cap) {
    std::vector<HWND> windows = windows_showing(wide(name, len));
    if (windows.empty()) return 0;
    DWORD process = 0;
    GetWindowThreadProcessId(windows.front(), &process);
    HANDLE handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, process);
    wchar_t path[1024] = {};
    DWORD size = 1024;
    if (handle) {
        QueryFullProcessImageNameW(handle, 0, path, &size);
        CloseHandle(handle);
    }
    const wchar_t* slash = wcsrchr(path, L'\\');
    return utf8_out(slash ? slash + 1 : path, out, cap);
}

// Closes what is left showing `name` among the new windows. Explorer's go by close_explorers, which
// takes only the tab.
extern "C" void bloodtray_probe_close_shown(const uint8_t* name, size_t len) {
    for (HWND window : windows_showing(wide(name, len))) {
        wchar_t kind[64] = {};
        GetClassNameW(window, kind, 64);
        if (wcscmp(kind, L"CabinetWClass") != 0) PostMessageW(window, WM_CLOSE, 0, 0);
    }
}

// Which window the user's typing goes to: 2 the picker, 1 the probe's window, 0 another program's.
extern "C" uint32_t bloodtray_probe_front(void) {
    HWND front = GetForegroundWindow();
    if (front && front == dialog_window()) return 2;
    return front == main_window() ? 1 : 0;
}

extern "C" uint32_t bloodtray_probe_dialog_up(void) {
    HWND dialog = dialog_window();
    HWND box = nullptr;
    if (dialog) EnumChildWindows(dialog, name_box, reinterpret_cast<LPARAM>(&box));
    return box != nullptr;
}

extern "C" uint64_t bloodtray_probe_dialog_title(uint8_t* out, size_t cap) {
    wchar_t title[128] = {};
    GetWindowTextW(dialog_window(), title, 128);
    return utf8_out(title, out, cap);
}

// The names in the picker's list of file types, one to a line.
extern "C" uint64_t bloodtray_probe_dialog_types(uint8_t* out, size_t cap) {
    std::wstring names;
    EnumChildWindows(
        dialog_window(),
        [](HWND window, LPARAM l) -> BOOL {
            if (GetDlgCtrlID(window) != 1136) return TRUE;
            std::wstring& names = *reinterpret_cast<std::wstring*>(l);
            int count = static_cast<int>(SendMessageW(window, CB_GETCOUNT, 0, 0));
            for (int i = 0; i < count; ++i) {
                wchar_t name[256] = {};
                if (SendMessageW(window, CB_GETLBTEXTLEN, i, 0) < 256) {
                    SendMessageW(window, CB_GETLBTEXT, i, reinterpret_cast<LPARAM>(name));
                }
                if (i) names += L'\n';
                names += name;
            }
            return FALSE;
        },
        reinterpret_cast<LPARAM>(&names));
    return utf8_out(names, out, cap);
}

// Puts `text` in the picker's box for a name, if there is any, and presses its main button.
extern "C" void bloodtray_probe_dialog_enter(const uint8_t* text, size_t len) {
    HWND dialog = dialog_window();
    HWND box = nullptr;
    EnumChildWindows(dialog, name_box, reinterpret_cast<LPARAM>(&box));
    if (!box) return;
    if (len) SendMessageW(box, WM_SETTEXT, 0, reinterpret_cast<LPARAM>(wide(text, len).c_str()));
    PostMessageW(dialog, WM_COMMAND, IDOK, 0);
}

extern "C" void bloodtray_probe_dialog_cancel(void) { PostMessageW(dialog_window(), WM_COMMAND, IDCANCEL, 0); }

extern "C" uint32_t bloodtray_probe_window_enabled(void) { return IsWindowEnabled(main_window()) != 0; }

extern "C" uint32_t bloodtray_probe_window_front(void) { return GetForegroundWindow() == main_window(); }

extern "C" uint32_t bloodtray_probe_spy(void) { return SetWindowSubclass(main_window(), spy, 2, 0) != 0; }

// The releases of the right button that the window saw, and how many of them came right after a move
// to the same point.
extern "C" uint32_t bloodtray_probe_rises(void) { return g_rises; }
extern "C" uint32_t bloodtray_probe_rises_moved(void) { return g_rises_moved; }

// Keeps the clipboard's text, to put it back later. 0 if it held nothing or plain text only, so the
// probe may use it. 1 if it holds something that could not be put back. 2 if it cannot be opened,
// as on a locked PC.
extern "C" uint32_t bloodtray_probe_clipboard_save(void) {
    HWND owner = clipboard_owner();
    uint32_t kept = 2;
    if (open_clipboard_patiently(owner)) {
        bool plain = true;
        for (UINT format = 0; (format = EnumClipboardFormats(format)) != 0;) {
            if (format != CF_UNICODETEXT && format != CF_TEXT && format != CF_OEMTEXT && format != CF_LOCALE) {
                plain = false;
            }
        }
        g_saved_any = IsClipboardFormatAvailable(CF_UNICODETEXT);
        kept = 1;
        if (plain) {
            g_saved = clipboard_text();
            kept = 0;
        }
        CloseClipboard();
    }
    DestroyWindow(owner);
    return kept;
}

// 1 if the clipboard again holds what save() found.
extern "C" uint32_t bloodtray_probe_clipboard_restore(void) {
    HWND owner = clipboard_owner();
    bool restored = false;
    if (open_clipboard_patiently(owner) && EmptyClipboard()) {
        restored = !g_saved_any;
        if (g_saved_any) {
            size_t bytes = (g_saved.size() + 1) * sizeof(wchar_t);
            if (HGLOBAL memory = GlobalAlloc(GMEM_MOVEABLE, bytes)) {
                memcpy(GlobalLock(memory), g_saved.c_str(), bytes);
                GlobalUnlock(memory);
                restored = SetClipboardData(CF_UNICODETEXT, memory) != nullptr;
                restored = restored && clipboard_text() == g_saved;
            }
        }
    }
    CloseClipboard();
    DestroyWindow(owner);
    return restored;
}

// The text on the clipboard. One more than `cap` if there is no text there.
extern "C" uint64_t bloodtray_probe_clipboard_read(uint8_t* out, size_t cap) {
    HWND owner = clipboard_owner();
    uint64_t length = cap + 1;
    if (open_clipboard_patiently(owner)) {
        if (IsClipboardFormatAvailable(CF_UNICODETEXT)) length = utf8_out(clipboard_text(), out, cap);
        CloseClipboard();
    }
    DestroyWindow(owner);
    return length;
}

// Plays another program that holds the clipboard for `ms`. Returns once it does.
extern "C" uint32_t bloodtray_probe_clipboard_hold(uint32_t ms) {
    HANDLE held = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    bool holds = false;
    g_holder = std::thread([held, ms, &holds] {
        HWND owner = clipboard_owner();
        bool mine = open_clipboard_patiently(owner);
        holds = mine;
        SetEvent(held);
        if (mine) {
            Sleep(ms);
            CloseClipboard();
        }
        DestroyWindow(owner);
    });
    WaitForSingleObject(held, INFINITE);
    CloseHandle(held);
    return holds;
}

extern "C" void bloodtray_probe_clipboard_wait(void) {
    if (g_holder.joinable()) g_holder.join();
}

// The names selected in the windows that show the folder `path`, one to a line.
extern "C" uint64_t bloodtray_probe_selected(const uint8_t* path, size_t len, uint8_t* out, size_t cap) {
    std::wstring names;
    for_folder_windows(wide(path, len), [&](IWebBrowser2*, IShellFolderViewDual* view) {
        FolderItems* items = nullptr;
        if (FAILED(view->SelectedItems(&items)) || !items) return;
        long count = 0;
        items->get_Count(&count);
        for (long i = 0; i < count; ++i) {
            VARIANT index{};
            index.vt = VT_I4;
            index.lVal = i;
            FolderItem* item = nullptr;
            BSTR name = nullptr;
            if (items->Item(index, &item) == S_OK && item && SUCCEEDED(item->get_Path(&name)) && name) {
                if (!names.empty()) names += L'\n';
                const wchar_t* slash = wcsrchr(name, L'\\');
                names += slash ? slash + 1 : name;
            }
            if (name) SysFreeString(name);
            if (item) item->Release();
        }
        items->Release();
    });
    return utf8_out(names, out, cap);
}

// Closes the windows, or tabs, that show the folder `path`, and no others.
extern "C" void bloodtray_probe_close_explorers(const uint8_t* path, size_t len) {
    for_folder_windows(wide(path, len), [](IWebBrowser2* browser, IShellFolderViewDual*) { browser->Quit(); });
}

extern "C" uint32_t bloodtray_probe_host_exists(void) { return host_window() != nullptr; }

extern "C" uint32_t bloodtray_probe_tray_present(void) {
    HWND host = host_window();
    return host && shell_has_icon(host);
}

extern "C" void bloodtray_probe_watch_stop(void) {
    g_icon_left = true;
    g_destroy_hook = SetWindowsHookExW(WH_CALLWNDPROC, on_sent, nullptr,
                                       GetWindowThreadProcessId(host_window(), nullptr));
}

// Whether the icon outlived the window that watch_stop() saw go.
extern "C" uint32_t bloodtray_probe_icon_left(void) {
    UnhookWindowsHookEx(g_destroy_hook);
    return g_icon_left;
}

// Takes the icon away behind the shim's back and says that Explorer has started again.
extern "C" void bloodtray_probe_restart_explorer(void) {
    NOTIFYICONDATAW data = tray_data();
    Shell_NotifyIconW(NIM_DELETE, &data);
    PostMessageW(data.hWnd, RegisterWindowMessageW(L"TaskbarCreated"), 0, 0);
}

extern "C" void bloodtray_probe_press_hotkey(uint32_t id) {
    PostMessageW(host_window(), WM_HOTKEY, id, 0);
}

// Whether nobody has Ctrl+Alt+Shift+F11.
extern "C" uint32_t bloodtray_probe_keys_free(void) {
    if (!RegisterHotKey(nullptr, 1, MOD_CONTROL | MOD_ALT | MOD_SHIFT, VK_F11)) return 0;
    UnregisterHotKey(nullptr, 1);
    return 1;
}

// What Explorer sends for a left click on the tray icon.
extern "C" void bloodtray_probe_click_icon(void) {
    PostMessageW(host_window(), kTrayMessage, 0, MAKELPARAM(NIN_SELECT, kTrayId));
}

// What Explorer sends for a click on a notification of the tray icon. Sent, so that the event is
// there when this returns.
extern "C" void bloodtray_probe_click_notification(void) {
    SendMessageW(host_window(), kTrayMessage, 0, MAKELPARAM(NIN_BALLOONUSERCLICK, kTrayId));
}

// What Explorer sends for a right click on the tray icon, with the menu to open above the corner
// where the tray is.
extern "C" void bloodtray_probe_open_menu(void) {
    RECT area{};
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
    PostMessageW(host_window(), kTrayMessage, MAKEWPARAM(area.right - 1, area.bottom - 1),
                 MAKELPARAM(WM_CONTEXTMENU, kTrayId));
}

// The text of the item `position` of the open menu as UTF-8, or 0 if there is none.
extern "C" uint64_t bloodtray_probe_menu_label(uint32_t position, uint8_t* out, size_t cap) {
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
extern "C" void bloodtray_probe_choose(uint32_t position) {
    HWND host = host_window();
    for (uint32_t i = 0; i <= position; ++i) PostMessageW(host, WM_KEYDOWN, VK_DOWN, 0);
    PostMessageW(host, WM_KEYDOWN, VK_RETURN, 0);
}

extern "C" void bloodtray_probe_close_menu(void) { SendMessageW(host_window(), WM_CANCELMODE, 0, 0); }

// A right click at a point of the window in logical points.
extern "C" void bloodtray_probe_right_click(uint32_t x, uint32_t y) {
    HWND window = main_window();
    UINT dpi = GetDpiForWindow(window);
    LPARAM at = MAKELPARAM(MulDiv(x, dpi, 96), MulDiv(y, dpi, 96));
    PostMessageW(window, WM_RBUTTONDOWN, MK_RBUTTON, at);
    PostMessageW(window, WM_RBUTTONUP, 0, at);
}

// A drop of `paths`, one to a line, as Explorer would post it. The window that takes it frees it.
extern "C" void bloodtray_probe_drop(const uint8_t* paths, size_t len) {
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

extern "C" uint32_t bloodtray_probe_window_visible(void) { return IsWindowVisible(main_window()) != 0; }

// Whether the window has the icon it should: the one in assets\icon.ico beside the program if
// there is such a file, else Windows' own.
extern "C" uint32_t bloodtray_probe_icon_right(void) {
    wchar_t path[1024];
    DWORD n = GetModuleFileNameW(nullptr, path, 1024);
    while (n > 0 && path[n - 1] != L'\\') --n;
    wcscpy_s(path + n, 1024 - n, L"assets\\icon.ico");
    bool has_file = GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES;
    HICON icon = reinterpret_cast<HICON>(SendMessageW(main_window(), WM_GETICON, ICON_BIG, 0));
    return icon && (icon != LoadIconW(nullptr, IDI_APPLICATION)) == has_file;
}
