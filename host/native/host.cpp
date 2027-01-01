// The Windows features Blood's UI library lacks: a tray icon, hotkeys, right clicks and file drops
// on the main window, and a single running copy. The pickers, Explorer and the clipboard are in
// shell.cpp.
//
// One thread owns a hidden window, which has the tray icon, its menu and the hotkeys. The exported
// functions are called from the thread that owns the main window. Events wait in one queue as
// UTF-8 lines of "kind\tid\tx\ty\ttext". No C++ exception may leave an exported function or a
// window procedure.

#include <initguid.h>

#include <windows.h>
#include <windowsx.h>
#include <commctrl.h>
#include <shellapi.h>
#include <shlobj_core.h>
#include <knownfolders.h>

#include <atomic>
#include <mutex>
#include <deque>
#include <set>
#include <string>
#include <thread>
#include <vector>
#include <stdint.h>
#include <string.h>

#include "host.h"

using namespace bloodtray_host;

extern "C" int32_t bloodtray_host_wheel(int32_t delta, uint32_t lines, uint32_t page);

namespace {

constexpr wchar_t kHostClass[] = L"BloodTrayHost";
// The hidden window's title, which a copy that is quitting takes off: a second copy then does not
// find it, and waits for the first one to be gone.
constexpr wchar_t kHostTitle[] = L"BloodTray host";
constexpr wchar_t kInstanceMutex[] = L"Local\\BloodTray";
constexpr wchar_t kShowMessage[] = L"BloodTray.Show";  // What a second copy posts to the first.
constexpr UINT kTrayMessage = WM_APP + 1;
constexpr UINT kHotkeyMessage = WM_APP + 2;
constexpr UINT kStopMessage = WM_APP + 3;
constexpr UINT kLeaveMessage = WM_APP + 4;
constexpr UINT kNotifyMessage = WM_APP + 5;
constexpr UINT kTipMessage = WM_APP + 6;
constexpr UINT kTrayId = 1;
// Events not yet taken; beyond it the oldest is dropped, but never the answer of a dialog.
constexpr size_t kQueueCap = 256;
// One more try for the tray icon: at sign-in, Explorer may not be ready for the first.
constexpr UINT_PTR kRetryTimer = 1;
constexpr UINT kRetryMs = 3000;
// How long a second copy looks for the first one's window: 200 tries of 50 ms, longer than a copy
// takes to quit.
constexpr int kFindTries = 200;
constexpr DWORD kFindPauseMs = 50;
// How long the end of the Windows session is held back for the app to finish. Windows calls a
// program that takes five seconds hung.
constexpr DWORD kSessionEndMs = 4500;

struct MenuItem {
    std::string action;
    std::wstring label;
};

struct Notification {
    std::wstring title;
    std::wstring text;
};

struct HotkeyRequest {
    int id;
    UINT mods;
    UINT vk;
};

// An icon, and whether it is ours to destroy.
struct Icon {
    HICON handle = nullptr;
    bool owned = false;
};

struct Queued {
    std::string line;
    bool answer;  // Of a dialog, which must reach the app.
};

std::mutex g_mutex;  // Guards the two below.
std::deque<Queued> g_events;
std::vector<MenuItem> g_menu;

// Set by the calling thread before the host thread starts.
std::wstring g_tip;
UINT g_taskbar_created = 0;
UINT g_show_message = 0;

std::atomic<bool> g_has_tray{false};  // Set by the host thread.

std::thread* g_thread = nullptr;  // Never destroyed while running, even if the app skips stop().
HWND g_host = nullptr;            // The hidden window.
HANDLE g_instance = nullptr;      // Held until the process exits.
HANDLE g_stopping = nullptr;      // Signalled by stop(); made by start() and kept.

// Only the host thread touches these.
Icon g_tray_icon;
Icon g_notice_icon;  // The large one, for notifications.
std::set<int> g_hotkeys;

// Only the thread that owns the main window touches these.
HWND g_main = nullptr;
Icon g_main_big;
Icon g_main_small;
HICON g_old_big = nullptr;
HICON g_old_small = nullptr;
// Ctrl (1) and Shift (2) as they were held for the last click or key in the main window. By the time
// the app hears of a quick click, they can be up again.
uint32_t g_held = 0;
int g_most_width = 0;  // Of the inside of the main window, in logical points; 0 for no limit.
int g_most_height = 0;

// The thread that takes the events. It sleeps between two looks for them, longer the less there is to do, so it
// is woken for each.
std::atomic<DWORD> g_taker{0};

// Copies `text` out if it fits, and returns its length either way.
size_t copy_out(const std::string& text, uint8_t* out, size_t cap) {
    if (!text.empty() && text.size() <= cap) memcpy(out, text.data(), text.size());
    return text.size();
}

void push_event(const char* kind, uint32_t id = 0, const std::string& x = "0",
                const std::string& y = "0", const std::string& text = std::string(), bool answer = false) {
    std::string line = std::string(kind) + '\t' + std::to_string(id) + '\t' + x + '\t' + y + '\t' + text;
    std::lock_guard<std::mutex> lock(g_mutex);
    g_events.push_back(Queued{std::move(line), answer});
    if (DWORD taker = g_taker) PostThreadMessageW(taker, WM_NULL, 0, 0);
    if (g_events.size() <= kQueueCap) return;
    for (auto at = g_events.begin(); at != g_events.end(); ++at) {
        if (!at->answer) {
            g_events.erase(at);
            return;
        }
    }
}

// The app's icon from assets\icon.ico beside the program, or else Windows' icon for applications.
Icon load_icon(int width, int height) {
    std::wstring path(MAX_PATH, L'\0');
    for (;;) {
        DWORD n = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
        if (n < path.size()) {
            path.resize(n);
            break;
        }
        path.resize(path.size() * 2);
    }
    size_t slash = path.find_last_of(L'\\');
    if (slash != std::wstring::npos) {  // Never from the current folder.
        path.resize(slash + 1);
        path += L"assets\\icon.ico";
        HANDLE icon = LoadImageW(nullptr, path.c_str(), IMAGE_ICON, width, height, LR_LOADFROMFILE);
        if (icon) return Icon{static_cast<HICON>(icon), true};
    }
    return Icon{LoadIconW(nullptr, IDI_APPLICATION), false};
}

void release_icon(Icon& icon) {
    if (icon.owned) DestroyIcon(icon.handle);
    icon = Icon();
}

NOTIFYICONDATAW tray_data(HWND host) {
    NOTIFYICONDATAW data{};
    data.cbSize = sizeof data;
    data.hWnd = host;
    data.uID = kTrayId;
    return data;
}

// Copies `text` into a field of NOTIFYICONDATAW, cut to what fits with the zero after it.
template <size_t N>
void fill(wchar_t (&field)[N], const std::wstring& text) {
    size_t n = text.size();
    if (n > N - 1) {
        n = N - 1;
        // Not between the two halves of a surrogate pair.
        if (IS_HIGH_SURROGATE(text[n - 1])) --n;
    }
    memcpy(field, text.data(), n * sizeof(wchar_t));
    field[n] = L'\0';
}

void add_tray_icon(HWND host) {
    NOTIFYICONDATAW data = tray_data(host);
    data.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP | NIF_SHOWTIP;
    data.uCallbackMessage = kTrayMessage;
    data.hIcon = g_tray_icon.handle;
    fill(data.szTip, g_tip);
    // The icon may still be there, as when Explorer reports a change of scale.
    bool up = Shell_NotifyIconW(NIM_ADD, &data) || Shell_NotifyIconW(NIM_MODIFY, &data);
    if (up) {
        data.uVersion = NOTIFYICON_VERSION_4;
        Shell_NotifyIconW(NIM_SETVERSION, &data);
    }
    g_has_tray = up;
}

// A notification from the tray icon, without a sound. True if Windows took it.
bool show_notification(HWND host, const Notification& notification) {
    // With no text, this would take a notification away instead.
    if (!g_has_tray || notification.text.empty()) return false;
    NOTIFYICONDATAW data = tray_data(host);
    // Without NIF_SHOWTIP a change of the icon turns its tooltip off.
    data.uFlags = NIF_INFO | NIF_SHOWTIP;
    data.dwInfoFlags = NIIF_USER | NIIF_LARGE_ICON | NIIF_NOSOUND;
    data.hBalloonIcon = g_notice_icon.handle;
    fill(data.szInfoTitle, notification.title);
    fill(data.szInfo, notification.text);
    return Shell_NotifyIconW(NIM_MODIFY, &data) != FALSE;
}

// Shows the tray menu at a point of the screen and waits until it closes.
void open_menu(HWND host, int x, int y) {
    std::vector<MenuItem> items;
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        items = g_menu;
    }
    if (items.empty()) return;
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    for (size_t i = 0; i < items.size(); ++i) {
        AppendMenuW(menu, MF_STRING, i + 1, items[i].label.c_str());
    }
    UINT align = GetSystemMetrics(SM_MENUDROPALIGNMENT) ? TPM_RIGHTALIGN : TPM_LEFTALIGN;
    // Without these two, the menu stays open when the user clicks elsewhere.
    SetForegroundWindow(host);
    int chosen = TrackPopupMenuEx(menu, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON | align,
                                  x, y, host, nullptr);
    PostMessageW(host, WM_NULL, 0, 0);
    DestroyMenu(menu);
    if (chosen > 0 && static_cast<size_t>(chosen) <= items.size()) {
        push_event("tray", 0, "0", "0", items[chosen - 1].action);
    }
}

bool set_hotkey(HWND host, const HotkeyRequest& request) {
    if (g_hotkeys.erase(request.id)) UnregisterHotKey(host, request.id);
    if (request.vk == 0) return true;
    if (!RegisterHotKey(host, request.id, request.mods | MOD_NOREPEAT, request.vk)) return false;
    g_hotkeys.insert(request.id);
    return true;
}

LRESULT CALLBACK host_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    try {
        if (message == g_taskbar_created) {  // Explorer has started again.
            add_tray_icon(window);
            return 0;
        }
        if (message == g_show_message) {  // A second copy was started.
            push_event("show");
            return 0;
        }
        switch (message) {
            case kTrayMessage:
                switch (LOWORD(l)) {
                    case NIN_SELECT:
                    case NIN_KEYSELECT:
                    case NIN_BALLOONUSERCLICK:
                        push_event("show");
                        break;
                    case WM_CONTEXTMENU:
                        open_menu(window, GET_X_LPARAM(w), GET_Y_LPARAM(w));
                        break;
                }
                return 0;
            case WM_HOTKEY:
                push_event("hotkey", static_cast<uint32_t>(w));
                return 0;
            case kHotkeyMessage:
                return set_hotkey(window, *reinterpret_cast<const HotkeyRequest*>(l));
            case kNotifyMessage:
                return show_notification(window, *reinterpret_cast<const Notification*>(l));
            case kTipMessage: {
                // Also what a new icon gets, as after a restart of Explorer.
                g_tip = *reinterpret_cast<const std::wstring*>(l);
                NOTIFYICONDATAW data = tray_data(window);
                data.uFlags = NIF_TIP | NIF_SHOWTIP;
                fill(data.szTip, g_tip);
                return g_has_tray && Shell_NotifyIconW(NIM_MODIFY, &data);
            }
            case kLeaveMessage:
                SetWindowTextW(window, L"");
                return 0;
            case kStopMessage:
                EndMenu();
                PostQuitMessage(0);
                return 0;
            case WM_TIMER:
                if (w != kRetryTimer) break;
                KillTimer(window, kRetryTimer);
                if (!g_has_tray) add_tray_icon(window);
                return 0;
            case WM_CLOSE:  // Only stop() ends this window.
                return 0;
            case WM_ENDSESSION:
                // The UI library says nothing of this, and Windows ends the process once its
                // windows have answered. So this answer waits until the app has finished, which
                // it shows by calling stop().
                if (w) {
                    push_event("end");
                    WaitForSingleObject(g_stopping, kSessionEndMs);
                }
                return 0;
        }
    } catch (...) {
        return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

// The host thread. It sets g_host, signals `ready` and serves the window until stop().
void run_host(HANDLE ready) {
    HINSTANCE instance = GetModuleHandleW(nullptr);
    HWND window = nullptr;
    try {
        WNDCLASSW window_class{};
        window_class.lpfnWndProc = host_proc;
        window_class.hInstance = instance;
        window_class.lpszClassName = kHostClass;
        RegisterClassW(&window_class);
        // A top-level window that is never shown: a message-only one would miss TaskbarCreated.
        window = CreateWindowExW(WS_EX_TOOLWINDOW, kHostClass, kHostTitle, WS_POPUP, 0, 0, 0, 0,
                                 nullptr, nullptr, instance, nullptr);
        if (window) {
            // Run as administrator, this window would else not hear these two from Explorer or
            // from a second copy that is not.
            ChangeWindowMessageFilterEx(window, g_show_message, MSGFLT_ALLOW, nullptr);
            ChangeWindowMessageFilterEx(window, g_taskbar_created, MSGFLT_ALLOW, nullptr);
            g_tray_icon = load_icon(GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON));
            g_notice_icon = load_icon(GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON));
            add_tray_icon(window);
            if (!g_has_tray) SetTimer(window, kRetryTimer, kRetryMs, nullptr);
        }
    } catch (...) {
    }
    g_host = window;
    SetEvent(ready);
    if (!window) return;

    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) DispatchMessageW(&message);

    for (int id : g_hotkeys) UnregisterHotKey(window, id);
    g_hotkeys.clear();
    NOTIFYICONDATAW data = tray_data(window);
    Shell_NotifyIconW(NIM_DELETE, &data);
    g_has_tray = false;
    DestroyWindow(window);
    UnregisterClassW(kHostClass, instance);
    release_icon(g_tray_icon);
    release_icon(g_notice_icon);
}

void push_drop(HDROP drop) {
    std::string paths;
    UINT count = DragQueryFileW(drop, 0xFFFFFFFF, nullptr, 0);
    for (UINT i = 0; i < count; ++i) {
        UINT len = DragQueryFileW(drop, i, nullptr, 0);
        if (len == 0) continue;
        std::wstring path(len + 1, L'\0');
        path.resize(DragQueryFileW(drop, i, path.data(), len + 1));
        if (!paths.empty()) paths += '\n';
        paths += to_utf8(path);
    }
    if (!paths.empty()) push_event("drop", 0, "0", "0", paths);
}

// `pixels` of a window at `dpi` in logical points, as a plain decimal with two places.
std::string points(int pixels, UINT dpi) {
    unsigned long long hundredths = (static_cast<unsigned long long>(pixels) * 9600 + dpi / 2) / dpi;
    std::string fraction = std::to_string(100 + hundredths % 100).substr(1);
    return std::to_string(hundredths / 100) + '.' + fraction;
}

void push_right_click(HWND window, WPARAM w, LPARAM l) {
    POINT at{GET_X_LPARAM(l), GET_Y_LPARAM(l)};
    RECT client;
    // A button held from inside the window can be let go outside it.
    if (!GetClientRect(window, &client) || !PtInRect(&client, at)) return;
    // After a turn of the wheel the UI library's hover is out of date until the pointer moves. Past
    // this hook, straight to the window's own procedure.
    DefSubclassProc(window, WM_MOUSEMOVE, w, l);
    UINT dpi = GetDpiForWindow(window);
    if (dpi == 0) dpi = USER_DEFAULT_SCREEN_DPI;
    push_event("right", 0, points(at.x, dpi), points(at.y, dpi));
}

LRESULT CALLBACK main_proc(HWND window, UINT message, WPARAM w, LPARAM l, UINT_PTR id, DWORD_PTR data);

// Caps the sizes in `limits` at the most the main window may have.
void cap_size(HWND window, MINMAXINFO& limits) {
    if (!g_most_width) return;
    UINT dpi = GetDpiForWindow(window);
    if (dpi == 0) dpi = USER_DEFAULT_SCREEN_DPI;
    RECT frame{0, 0, MulDiv(g_most_width, dpi, USER_DEFAULT_SCREEN_DPI),
               MulDiv(g_most_height, dpi, USER_DEFAULT_SCREEN_DPI)};
    AdjustWindowRectExForDpi(&frame, static_cast<DWORD>(GetWindowLongPtrW(window, GWL_STYLE)), FALSE,
                             static_cast<DWORD>(GetWindowLongPtrW(window, GWL_EXSTYLE)), dpi);
    limits.ptMaxTrackSize = POINT{frame.right - frame.left, frame.bottom - frame.top};
    limits.ptMaxSize = limits.ptMaxTrackSize;
}

// Undoes what adopt() did to the main window.
void release_main() {
    if (!g_main || GetWindowThreadProcessId(g_main, nullptr) != GetCurrentThreadId()) return;
    cancel_dialog();  // Its owner is going.
    RemoveWindowSubclass(g_main, main_proc, 1);
    DragAcceptFiles(g_main, FALSE);
    SendMessageW(g_main, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(g_old_big));
    SendMessageW(g_main, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(g_old_small));
    release_icon(g_main_big);
    release_icon(g_main_small);
    g_main = nullptr;
}

LRESULT CALLBACK main_proc(HWND window, UINT message, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR) {
    try {
        switch (message) {
            case WM_DROPFILES: {
                HDROP drop = reinterpret_cast<HDROP>(w);
                try {
                    push_drop(drop);
                } catch (...) {
                }
                DragFinish(drop);
                return 0;
            }
            case WM_LBUTTONDOWN:
            case WM_LBUTTONDBLCLK:
                g_held = (w & MK_CONTROL ? 1u : 0u) | (w & MK_SHIFT ? 2u : 0u);
                break;
            case WM_KEYDOWN:
                g_held = (GetKeyState(VK_CONTROL) < 0 ? 1u : 0u) | (GetKeyState(VK_SHIFT) < 0 ? 2u : 0u);
                break;
            case WM_RBUTTONUP:
                push_right_click(window, w, l);
                break;  // The UI library has to see it too.
            case WM_MOUSEWHEEL: {
                UINT lines = 3;
                SystemParametersInfoW(SPI_GETWHEELSCROLLLINES, 0, &lines, 0);
                RECT client{};
                GetClientRect(window, &client);
                UINT dpi = GetDpiForWindow(window);
                int page = MulDiv(client.bottom, 96, dpi ? static_cast<int>(dpi) : 96);
                int turn = bloodtray_host_wheel(GET_WHEEL_DELTA_WPARAM(w), lines, static_cast<uint32_t>(page));
                return DefSubclassProc(window, message, MAKEWPARAM(LOWORD(w), static_cast<WORD>(static_cast<short>(turn))), l);
            }
            case WM_GETMINMAXINFO: {
                // The UI library gives the least size; the most comes on top.
                LRESULT result = DefSubclassProc(window, message, w, l);
                cap_size(window, *reinterpret_cast<MINMAXINFO*>(l));
                return result;
            }
            case WM_NCDESTROY:
                release_main();
                break;
        }
    } catch (...) {
    }
    return DefSubclassProc(window, message, w, l);
}

struct Search {
    std::wstring title;
    HWND found;
};

BOOL CALLBACK match_title(HWND window, LPARAM l) {
    Search& search = *reinterpret_cast<Search*>(l);
    try {
        std::wstring title(static_cast<size_t>(GetWindowTextLengthW(window)) + 1, L'\0');
        title.resize(GetWindowTextW(window, title.data(), static_cast<int>(title.size())));
        if (title != search.title) return TRUE;
    } catch (...) {
        return TRUE;
    }
    search.found = window;
    return FALSE;
}

}  // namespace

namespace bloodtray_host {

std::wstring to_utf16(const uint8_t* text, size_t len) {
    if (len == 0) return std::wstring();
    const char* chars = reinterpret_cast<const char*>(text);
    int n = MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), nullptr, 0);
    std::wstring wide(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), wide.data(), n);
    return wide;
}

// An unpaired surrogate, which a file name may hold, becomes U+FFFD.
std::string to_utf8(const std::wstring& text) {
    if (text.empty()) return std::string();
    int len = static_cast<int>(text.size());
    int n = WideCharToMultiByte(CP_UTF8, 0, text.data(), len, nullptr, 0, nullptr, nullptr);
    std::string narrow(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, text.data(), len, narrow.data(), n, nullptr, nullptr);
    return narrow;
}

void push_answer(const char* kind, const std::string& text) {
    push_event(kind, 0, "0", "0", text, true);
}

bool wait_serving_sent(HANDLE handle, DWORD ms) {
    ULONGLONG end = GetTickCount64() + ms;
    for (;;) {
        DWORD left = INFINITE;
        if (ms != INFINITE) {
            ULONGLONG now = GetTickCount64();
            left = now < end ? static_cast<DWORD>(end - now) : 0;
        }
        DWORD got = MsgWaitForMultipleObjects(1, &handle, FALSE, left, QS_SENDMESSAGE);
        if (got != WAIT_OBJECT_0 + 1) return got == WAIT_OBJECT_0;
        MSG message;
        PeekMessageW(&message, nullptr, 0, 0, PM_NOREMOVE | PM_QS_SENDMESSAGE);
    }
}

HWND main_window() { return g_main; }

}  // namespace bloodtray_host

// 1 if this is the first copy. Else the first one is asked to show itself, and the answer is 0. A
// first copy that is leaving is waited for instead, and this copy then is the first.
extern "C" uint32_t bloodtray_host_first_instance(void) {
    if (g_instance) return 1;
    for (int attempt = 0; attempt < kFindTries; ++attempt) {
        HANDLE mutex = CreateMutexW(nullptr, FALSE, kInstanceMutex);
        DWORD error = GetLastError();
        if (mutex && error != ERROR_ALREADY_EXISTS) {
            g_instance = mutex;
            return 1;
        }
        // With no mutex at all, two copies are better than none.
        if (!mutex && error != ERROR_ACCESS_DENIED) return 1;
        // Closed at once, so that the next try sees whether the first copy has exited.
        if (mutex) CloseHandle(mutex);
        // The first copy may not have made its window yet.
        if (HWND other = FindWindowW(kHostClass, kHostTitle)) {
            DWORD process = 0;
            GetWindowThreadProcessId(other, &process);
            AllowSetForegroundWindow(process);
            // Posted, so that a first copy that is stuck does not hold this one up.
            PostMessageW(other, RegisterWindowMessageW(kShowMessage), 0, 0);
            return 0;
        }
        Sleep(kFindPauseMs);
    }
    return 0;
}

// 1 if the tray icon is up.
extern "C" uint32_t bloodtray_host_start(const uint8_t* tip, size_t tip_len) {
    if (g_thread) return g_has_tray;
    try {
        // The UI library asks for this too; the hidden window must not be made before it.
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        g_tip = to_utf16(tip, tip_len);
        g_taskbar_created = RegisterWindowMessageW(L"TaskbarCreated");
        g_show_message = RegisterWindowMessageW(kShowMessage);
        if (!g_stopping) g_stopping = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        if (g_stopping) ResetEvent(g_stopping);
        HANDLE ready = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        if (!ready) return 0;
        try {
            g_thread = new std::thread(run_host, ready);
            wait_serving_sent(ready, INFINITE);
        } catch (...) {
        }
        CloseHandle(ready);
        if (g_thread && !g_host) {  // The window could not be made.
            g_thread->join();
            delete g_thread;
            g_thread = nullptr;
        }
    } catch (...) {
    }
    return g_has_tray;
}

extern "C" uint32_t bloodtray_host_has_tray(void) { return g_has_tray; }

extern "C" void bloodtray_host_stop(void) {
    try {
        if (g_stopping) SetEvent(g_stopping);  // The host thread may be waiting for it.
        close_dialog();
        release_main();
        if (g_thread) {
            PostMessageW(g_host, kStopMessage, 0, 0);
            wait_serving_sent(g_thread->native_handle(), INFINITE);
            g_thread->join();
            delete g_thread;
            g_thread = nullptr;
            g_host = nullptr;
        }
        // Nothing adds to the queue now, and a later start() must not find what was left in it,
        // except the answers of dialogs.
        std::lock_guard<std::mutex> lock(g_mutex);
        std::erase_if(g_events, [](const Queued& event) { return !event.answer; });
    } catch (...) {
    }
}

extern "C" uint32_t bloodtray_host_adopt(const uint8_t* title, size_t title_len) {
    try {
        if (g_main) return 1;
        Search search{to_utf16(title, title_len), nullptr};
        EnumThreadWindows(GetCurrentThreadId(), match_title, reinterpret_cast<LPARAM>(&search));
        if (!search.found || !SetWindowSubclass(search.found, main_proc, 1, 0)) return 0;
        g_main = search.found;
        DragAcceptFiles(g_main, TRUE);
        UINT dpi = GetDpiForWindow(g_main);
        g_main_big = load_icon(GetSystemMetricsForDpi(SM_CXICON, dpi), GetSystemMetricsForDpi(SM_CYICON, dpi));
        g_main_small = load_icon(GetSystemMetricsForDpi(SM_CXSMICON, dpi), GetSystemMetricsForDpi(SM_CYSMICON, dpi));
        g_old_big = reinterpret_cast<HICON>(SendMessageW(
            g_main, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(g_main_big.handle)));
        g_old_small = reinterpret_cast<HICON>(SendMessageW(
            g_main, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(g_main_small.handle)));
        settle(g_main);
        return 1;
    } catch (...) {
        return 0;
    }
}

// The length of the oldest event's line, 0 if there is none. The line is taken only if it fits.
extern "C" uint64_t bloodtray_host_next(uint8_t* out, size_t cap) {
    g_taker = GetCurrentThreadId();
    try {
        std::lock_guard<std::mutex> lock(g_mutex);
        if (g_events.empty()) return 0;
        size_t length = copy_out(g_events.front().line, out, cap);
        if (length <= cap) g_events.pop_front();
        return length;
    } catch (...) {
        return 0;
    }
}

// `items` holds an action and a label for each item, each of them followed by a zero byte.
extern "C" void bloodtray_host_menu(const uint8_t* items, size_t len) {
    try {
        std::vector<std::string> texts;
        size_t start = 0;
        for (size_t i = 0; i < len; ++i) {
            if (items[i] == 0) {
                texts.emplace_back(reinterpret_cast<const char*>(items) + start, i - start);
                start = i + 1;
            }
        }
        std::vector<MenuItem> menu;
        for (size_t i = 0; i + 1 < texts.size(); i += 2) {
            std::wstring label = to_utf16(reinterpret_cast<const uint8_t*>(texts[i + 1].data()), texts[i + 1].size());
            // A menu reads a single & as an underline for the next letter.
            for (size_t at = label.find(L'&'); at != std::wstring::npos; at = label.find(L'&', at + 2)) {
                label.insert(at, 1, L'&');
            }
            menu.push_back(MenuItem{texts[i], label});
        }
        std::lock_guard<std::mutex> lock(g_mutex);
        g_menu = std::move(menu);
    } catch (...) {
    }
}

extern "C" uint32_t bloodtray_host_hotkey(uint32_t id, uint32_t mods, uint32_t vk) {
    // Windows keeps the ids above 0xBFFF for libraries.
    if (!g_host || id > 0xBFFF) return 0;
    HotkeyRequest request{static_cast<int>(id), mods, vk};
    return SendMessageW(g_host, kHotkeyMessage, 0, reinterpret_cast<LPARAM>(&request)) != 0;
}

// `title` and `text` of a notification. 1 if Windows took it.
extern "C" uint32_t bloodtray_host_notify(const uint8_t* title, size_t title_len,
                                        const uint8_t* text, size_t text_len) {
    if (!g_host) return 0;
    try {
        Notification notification{to_utf16(title, title_len), to_utf16(text, text_len)};
        return SendMessageW(g_host, kNotifyMessage, 0, reinterpret_cast<LPARAM>(&notification)) != 0;
    } catch (...) {
        return 0;
    }
}

// Another tooltip for the tray icon. 1 if Windows took it.
extern "C" uint32_t bloodtray_host_tip(const uint8_t* text, size_t text_len) {
    if (!g_host) return 0;
    try {
        const std::wstring tip = to_utf16(text, text_len);
        return SendMessageW(g_host, kTipMessage, 0, reinterpret_cast<LPARAM>(&tip)) != 0;
    } catch (...) {
        return 0;
    }
}

extern "C" void bloodtray_host_show_window(uint32_t on) {
    if (!g_main) return;
    if (!on) {
        ShowWindow(g_main, SW_HIDE);
        return;
    }
    ShowWindow(g_main, IsIconic(g_main) ? SW_RESTORE : SW_SHOW);
    // While a dialog is open the window is disabled, and what the user can use is the dialog.
    SetForegroundWindow(GetLastActivePopup(g_main));
}

// The main window's placement (1 normal, 2 maximized, 3 minimized, 4 full screen) above bit 48,
// and the width and height of its inside in logical points in 24 bits each. 0 before adopt().
extern "C" uint64_t bloodtray_host_window(void) {
    if (!g_main) return 0;
    uint64_t placement = 1;
    if (IsIconic(g_main)) {
        placement = 3;
    } else if (!(GetWindowLongPtrW(g_main, GWL_STYLE) & WS_CAPTION)) {
        placement = 4;
    } else if (IsZoomed(g_main)) {
        placement = 2;
    }
    RECT client{};
    GetClientRect(g_main, &client);
    int dpi = static_cast<int>(GetDpiForWindow(g_main));
    if (dpi == 0) dpi = USER_DEFAULT_SCREEN_DPI;
    uint64_t width = static_cast<uint64_t>(MulDiv(client.right, USER_DEFAULT_SCREEN_DPI, dpi));
    uint64_t height = static_cast<uint64_t>(MulDiv(client.bottom, USER_DEFAULT_SCREEN_DPI, dpi));
    return placement << 48 | (width & 0xFFFFFF) << 24 | (height & 0xFFFFFF);
}

// Sizes the inside of the main window, in logical points, within the work area of its screen. This
// is not the UI library's own call, so the library hears of the new size from Windows, which it
// does not after a resize of its own.
extern "C" void bloodtray_host_resize(uint32_t width, uint32_t height) {
    if (!g_main) return;
    if (IsZoomed(g_main) || IsIconic(g_main)) ShowWindow(g_main, SW_RESTORE);
    UINT dpi = GetDpiForWindow(g_main);
    if (dpi == 0) dpi = USER_DEFAULT_SCREEN_DPI;
    RECT frame{0, 0, MulDiv(static_cast<int>(width), dpi, USER_DEFAULT_SCREEN_DPI),
               MulDiv(static_cast<int>(height), dpi, USER_DEFAULT_SCREEN_DPI)};
    AdjustWindowRectExForDpi(&frame, static_cast<DWORD>(GetWindowLongPtrW(g_main, GWL_STYLE)), FALSE,
                             static_cast<DWORD>(GetWindowLongPtrW(g_main, GWL_EXSTYLE)), dpi);
    RECT at{};
    MONITORINFO screen{};
    screen.cbSize = sizeof screen;
    if (!GetWindowRect(g_main, &at) ||
        !GetMonitorInfoW(MonitorFromWindow(g_main, MONITOR_DEFAULTTONEAREST), &screen)) {
        return;
    }
    const RECT& work = screen.rcWork;
    LONG w = frame.right - frame.left;
    LONG h = frame.bottom - frame.top;
    if (w > work.right - work.left) w = work.right - work.left;
    if (h > work.bottom - work.top) h = work.bottom - work.top;
    LONG x = at.left;
    LONG y = at.top;
    if (x > work.right - w) x = work.right - w;
    if (y > work.bottom - h) y = work.bottom - h;
    if (x < work.left) x = work.left;
    if (y < work.top) y = work.top;
    SetWindowPos(g_main, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
}

// Gives Windows back the memory that is not in use at the moment. What is needed again comes back by itself.
extern "C" void bloodtray_host_rest() {
    SetProcessWorkingSetSize(GetCurrentProcess(), static_cast<SIZE_T>(-1), static_cast<SIZE_T>(-1));
}

// Takes the title off the hidden window. Posted, as the host thread may be busy holding back the
// end of the Windows session.
extern "C" void bloodtray_host_leaving(void) {
    if (g_host) PostMessageW(g_host, kLeaveMessage, 0, 0);
}

// Holds the inside of the main window to at most this size in logical points, 0 by 0 for any, and
// gives it the maximize button or takes it away. Without the button there is no maximizing by the
// title bar or by the keys either.
// A turn of the wheel as the UI library has to be told of it. The library scrolls 24 points for each
// notch, whatever Windows is set to. `lines` is that setting, WHEEL_PAGESCROLL for whole screens of
// `page` points. A line is a third of 100 points, as in browsers. What a small step leaves over is
// kept for the next one that goes the same way.
extern "C" int32_t bloodtray_host_wheel(int32_t delta, uint32_t lines, uint32_t page) {
    static int64_t left = 0;
    constexpr int64_t kLibrary = 24;
    // Points for one notch, three times over so that a line is a whole number.
    int64_t points = lines == WHEEL_PAGESCROLL ? int64_t{page} * 27 / 10 : int64_t{lines} * 100;
    int64_t turned = int64_t{delta} * points;
    if ((turned > 0) != (left > 0)) left = 0;
    turned += left;
    constexpr int64_t kUnit = 3 * kLibrary;
    int64_t whole = turned / kUnit;
    left = turned - whole * kUnit;
    // A message carries the turn in 16 bits.
    if (whole > SHRT_MAX) whole = SHRT_MAX;
    if (whole < -SHRT_MAX) whole = -SHRT_MAX;
    return static_cast<int32_t>(whole);
}

extern "C" void bloodtray_host_limit(uint32_t width, uint32_t height, uint32_t maximizable) {
    if (!g_main) return;
    g_most_width = static_cast<int>(width);
    g_most_height = static_cast<int>(height);
    LONG_PTR style = GetWindowLongPtrW(g_main, GWL_STYLE);
    LONG_PTR wanted = maximizable ? style | WS_MAXIMIZEBOX : style & ~static_cast<LONG_PTR>(WS_MAXIMIZEBOX);
    if (wanted == style) return;
    SetWindowLongPtrW(g_main, GWL_STYLE, wanted);
    SetWindowPos(g_main, nullptr, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
}

extern "C" uint32_t bloodtray_host_held_keys(void) { return g_held; }

extern "C" uint32_t bloodtray_host_language(void) { return GetUserDefaultUILanguage(); }

// Shows `text` in a message box of its own and waits for it to be closed.
extern "C" void bloodtray_host_alert(const uint8_t* text, size_t len) {
    try {
        MessageBoxW(nullptr, to_utf16(text, len).c_str(), L"BloodTray",
                    MB_OK | MB_ICONERROR | MB_SETFOREGROUND);
    } catch (...) {
    }
}

// Writes the path of the folder `kind` (0 Downloads, 1 roaming AppData) if it fits, and returns its
// length, 0 if Windows cannot say.
extern "C" uint64_t bloodtray_host_folder(uint32_t kind, uint8_t* out, size_t cap) {
    PWSTR path = nullptr;
    size_t length = 0;
    try {
        REFKNOWNFOLDERID id = kind == 0 ? FOLDERID_Downloads : FOLDERID_RoamingAppData;
        if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, nullptr, &path))) {
            length = copy_out(to_utf8(path), out, cap);
        }
    } catch (...) {
    }
    CoTaskMemFree(path);
    return length;
}
