// What the app asks of the Windows shell: the file and folder pickers, showing a file in Explorer,
// opening a folder and copying text. The exported functions are called from the thread that owns the
// main window. No C++ exception may leave an exported function or a thread.

#include <windows.h>
#include <shellapi.h>
#include <shlobj_core.h>
#include <shobjidl_core.h>

#include <atomic>
#include <memory>
#include <string>
#include <thread>
#include <vector>
#include <stdint.h>
#include <string.h>
#include <wchar.h>

#include "host.h"

using namespace traylit_host;

namespace {

constexpr UINT kCancelPollMs = 50;     // How often an open dialog looks for a request to close.
constexpr DWORD kCloseWaitMs = 5000;   // How long stop() waits for a dialog to go.
constexpr DWORD kCheckWaitMs = 1000;   // How long to wait to learn whether a path is there.
constexpr ULONGLONG kClipboardMs = 80;  // How long to wait for another program's clipboard.
constexpr DWORD kClipboardPauseMs = 5;

struct Release {
    void operator()(IUnknown* object) const { object->Release(); }
};
template <class T>
using Com = std::unique_ptr<T, Release>;

// One picker, from the call that opens it to its answer.
struct Dialog {
    bool folder = false;
    bool many = false;
    HWND owner = nullptr;
    std::wstring title;
    std::wstring start;                  // The folder picker's first folder.
    std::vector<std::wstring> extensions;  // The file picker's, without dots.
    std::wstring all_files;              // What the file picker calls its filter for every file.
    HANDLE done = nullptr;               // Signalled when the dialog's thread has finished.
    std::atomic<bool> cancel{false};
    std::atomic<bool> answered{false};
    IFileOpenDialog* open = nullptr;     // Only the dialog's thread touches it.

    ~Dialog() {
        if (done) CloseHandle(done);
    }
};

// The latest dialog. Only the thread that owns the main window touches this.
std::shared_ptr<Dialog> g_dialog;
// The dialog that this thread shows, for its timer.
thread_local Dialog* t_dialog = nullptr;

// Sends the one answer of `dialog`, unless it has had it.
void answer(Dialog& dialog, const std::string& text) {
    if (dialog.answered.exchange(true)) return;
    const char* kind = dialog.folder ? "folder" : "picked";
    try {
        push_answer(kind, text);
    } catch (...) {
        try {
            push_answer(kind, std::string());
        } catch (...) {
        }
    }
}

BOOL CALLBACK close_box(HWND window, LPARAM) {
    wchar_t name[8];
    if (IsWindowVisible(window) && IsWindowEnabled(window) && GetClassNameW(window, name, 8) &&
        wcscmp(name, L"#32770") == 0) {
        PostMessageW(window, WM_CLOSE, 0, 0);
    }
    return TRUE;
}

// Runs inside the dialog's own message loop, so it may use the dialog.
void CALLBACK check_cancel(HWND, UINT, UINT_PTR, DWORD) {
    Dialog* dialog = t_dialog;
    if (!dialog || !dialog->cancel) return;
    // A message box on top of the dialog has to go first; the next tick gets what is under it.
    EnumThreadWindows(GetCurrentThreadId(), close_box, 0);
    dialog->open->Close(HRESULT_FROM_WIN32(ERROR_CANCELLED));
}

// One filter with all the extensions, and one for every file.
void set_types(IFileOpenDialog* open, const Dialog& dialog) {
    std::wstring name;
    std::wstring pattern;
    for (const std::wstring& extension : dialog.extensions) {
        if (!pattern.empty()) {
            name += L", ";
            pattern += L';';
        }
        name += extension;
        pattern += L"*." + extension;
    }
    if (!name.empty()) CharUpperBuffW(name.data(), static_cast<DWORD>(name.size()));
    const wchar_t* all = dialog.all_files.empty() ? L"*.*" : dialog.all_files.c_str();
    COMDLG_FILTERSPEC types[] = {{name.c_str(), pattern.c_str()}, {all, L"*.*"}};
    if (pattern.empty()) {
        open->SetFileTypes(1, types + 1);
    } else {
        open->SetFileTypes(2, types);
    }
}

// Opens the folder picker in `start`, if that is a folder that can be found.
void start_in(IFileOpenDialog* open, const std::wstring& start) {
    IShellItem* raw = nullptr;
    if (FAILED(SHCreateItemFromParsingName(start.c_str(), nullptr, IID_PPV_ARGS(&raw)))) return;
    Com<IShellItem> item(raw);
    SFGAOF attributes = 0;
    if (SUCCEEDED(item->GetAttributes(SFGAO_FOLDER, &attributes)) && (attributes & SFGAO_FOLDER)) {
        open->SetFolder(item.get());
    }
}

// The path of `item` if it is a file, or for `folder` a folder, on a disk. Else empty, as for a
// name that would not fit on the queue's line.
std::wstring disk_path(IShellItem* item, bool folder) {
    SFGAOF attributes = 0;
    if (FAILED(item->GetAttributes(SFGAO_FILESYSTEM | SFGAO_FOLDER | SFGAO_STREAM, &attributes))) {
        return std::wstring();
    }
    // A zip file is a folder to the shell, but one with a stream of bytes.
    bool is_folder = (attributes & SFGAO_FOLDER) && !(attributes & SFGAO_STREAM);
    if (!(attributes & SFGAO_FILESYSTEM) || is_folder != folder) return std::wstring();
    PWSTR raw = nullptr;
    if (FAILED(item->GetDisplayName(SIGDN_FILESYSPATH, &raw))) return std::wstring();
    std::unique_ptr<wchar_t, decltype(&CoTaskMemFree)> path(raw, CoTaskMemFree);
    if (wcspbrk(path.get(), L"\t\r\n")) return std::wstring();
    return path.get();
}

// What the user chose, one path to a line.
std::string chosen(IFileOpenDialog* open, bool folder) {
    IShellItemArray* raw_items = nullptr;
    if (FAILED(open->GetResults(&raw_items))) return std::string();
    Com<IShellItemArray> items(raw_items);
    DWORD count = 0;
    if (FAILED(items->GetCount(&count))) return std::string();
    std::string paths;
    for (DWORD i = 0; i < count; ++i) {
        IShellItem* raw = nullptr;
        if (FAILED(items->GetItemAt(i, &raw))) continue;
        Com<IShellItem> item(raw);
        std::wstring path = disk_path(item.get(), folder);
        if (path.empty()) continue;
        if (!paths.empty()) paths += '\n';
        paths += to_utf8(path);
    }
    return paths;
}

// Shows the dialog and waits until it closes. Empty if it was cancelled or could not be shown.
std::string choose(Dialog& dialog) {
    IFileOpenDialog* raw = nullptr;
    if (FAILED(CoCreateInstance(__uuidof(FileOpenDialog), nullptr, CLSCTX_INPROC_SERVER,
                                IID_PPV_ARGS(&raw)))) {
        return std::string();
    }
    Com<IFileOpenDialog> open(raw);
    DWORD options = 0;
    open->GetOptions(&options);
    options |= FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR | FOS_DONTADDTORECENT;
    if (dialog.folder) {
        options |= FOS_PICKFOLDERS;
    } else if (dialog.many) {
        options |= FOS_ALLOWMULTISELECT;
    }
    open->SetOptions(options);
    if (!dialog.title.empty()) open->SetTitle(dialog.title.c_str());
    if (!dialog.folder) set_types(open.get(), dialog);
    if (!dialog.start.empty()) start_in(open.get(), dialog.start);

    UINT_PTR timer = SetTimer(nullptr, 0, kCancelPollMs, check_cancel);
    dialog.open = open.get();
    t_dialog = &dialog;
    bool accepted = !dialog.cancel && SUCCEEDED(open->Show(dialog.owner));
    t_dialog = nullptr;
    dialog.open = nullptr;
    KillTimer(nullptr, timer);
    return accepted ? chosen(open.get(), dialog.folder) : std::string();
}

// A modal dialog disables its owner and should enable it again. This makes sure of it.
void give_back(HWND owner) {
    if (!IsWindow(owner)) return;
    EnableWindow(owner, TRUE);
    if (IsWindowVisible(owner)) SetForegroundWindow(owner);
}

// The dialog's thread, with a COM apartment of its own.
void run_dialog(std::shared_ptr<Dialog> dialog) {
    std::string paths;
    if (SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) {
        try {
            paths = choose(*dialog);
        } catch (...) {
        }
        t_dialog = nullptr;
        CoUninitialize();
    }
    give_back(dialog->owner);
    answer(*dialog, paths);
    SetEvent(dialog->done);
}

// False if a dialog is already open, if adopt() has taken no window or if there is no thread.
bool open_dialog(std::shared_ptr<Dialog> dialog) {
    if (g_dialog && !g_dialog->answered) return false;
    dialog->owner = main_window();
    if (!dialog->owner) return false;
    dialog->done = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    if (!dialog->done) return false;
    std::thread(run_dialog, dialog).detach();
    g_dialog = std::move(dialog);
    return true;
}

// `path` with backslashes if it names a drive or a share in full, else empty. So a relative name, a
// web address, a device and a name with a zero in it all come out empty. The `\\?\` in front of a
// long path, as the pickers give it, is taken off: the shell's parser does not know it.
std::wstring full_path(const uint8_t* text, size_t len) {
    std::wstring path = to_utf16(text, len);
    if (path.find(L'\0') != std::wstring::npos) return std::wstring();
    for (wchar_t& c : path) {
        if (c == L'/') c = L'\\';
    }
    if (path.starts_with(L"\\\\?\\UNC\\")) {
        path.erase(2, 6);
    } else if (path.starts_with(L"\\\\?\\")) {
        path.erase(0, 4);
    }
    if (path.size() < 3) return std::wstring();
    bool drive = IsCharAlphaW(path[0]) && path[1] == L':' && path[2] == L'\\';
    bool share = path[0] == L'\\' && path[1] == L'\\' && !wcschr(L"?.\\", path[2]);
    if (!drive && !share) return std::wstring();
    // Takes out "." and "..", and the dots and spaces that Windows ignores at the end of a name.
    DWORD size = GetFullPathNameW(path.c_str(), 0, nullptr, nullptr);
    std::wstring full(size, L'\0');
    full.resize(GetFullPathNameW(path.c_str(), size, full.data(), nullptr));
    return full;
}

// The form in which the file functions take a path longer than MAX_PATH.
std::wstring extended(const std::wstring& path) {
    if (path.size() < MAX_PATH) return path;
    if (path[0] == L'\\') return L"\\\\?\\UNC\\" + path.substr(2);
    return L"\\\\?\\" + path;
}

enum Verdict : int { kAsking, kThere, kNotThere, kGivenUp };

// One request to show something in Explorer.
struct Showing {
    std::wstring path;
    bool open = false;  // Open this folder, rather than select this item in its folder.
    HANDLE checked = nullptr;
    std::atomic<int> verdict{kAsking};

    ~Showing() {
        if (checked) CloseHandle(checked);
    }
};

void show_in_explorer(const Showing& showing) {
    PIDLIST_ABSOLUTE item = nullptr;
    if (FAILED(SHParseDisplayName(showing.path.c_str(), nullptr, &item, 0, nullptr))) return;
    if (showing.open) {
        // By its item ID and not by its name: for a name without an extension, ShellExecute would
        // also look for a program such as name.exe or name.cmd.
        SHELLEXECUTEINFOW run{};
        run.cbSize = sizeof run;
        run.fMask = SEE_MASK_IDLIST | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;
        run.lpIDList = item;
        run.nShow = SW_SHOWNORMAL;
        ShellExecuteExW(&run);
    } else {
        SHOpenFolderAndSelectItems(item, 0, nullptr, 0);
    }
    ILFree(item);
}

// Looks for the path and then has Explorer show it, both away from the caller's thread: a share
// that does not answer and a cold Explorer each take long.
void run_showing(std::shared_ptr<Showing> showing) {
    try {
        DWORD attributes = GetFileAttributesW(extended(showing->path).c_str());
        bool there = attributes != INVALID_FILE_ATTRIBUTES &&
                     (!showing->open || (attributes & FILE_ATTRIBUTE_DIRECTORY));
        int asking = kAsking;
        bool heard = showing->verdict.compare_exchange_strong(asking, there ? kThere : kNotThere);
        SetEvent(showing->checked);
        // Not after the caller was told that it failed.
        if (!heard || !there) return;
        if (SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) {
            show_in_explorer(*showing);
            CoUninitialize();
        }
    } catch (...) {
    }
}

uint32_t show(const uint8_t* text, size_t len, bool open) {
    try {
        auto showing = std::make_shared<Showing>();
        showing->path = full_path(text, len);
        if (showing->path.empty()) return 0;
        showing->open = open;
        showing->checked = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        if (!showing->checked) return 0;
        std::thread(run_showing, showing).detach();
        int asking = kAsking;
        if (WaitForSingleObject(showing->checked, kCheckWaitMs) != WAIT_OBJECT_0 &&
            showing->verdict.compare_exchange_strong(asking, kGivenUp)) {
            return 0;
        }
        return showing->verdict == kThere;
    } catch (...) {
        return 0;
    }
}

bool open_clipboard(HWND owner) {
    ULONGLONG end = GetTickCount64() + kClipboardMs;
    while (!OpenClipboard(owner)) {
        if (GetTickCount64() >= end) return false;
        Sleep(kClipboardPauseMs);
    }
    return true;
}

bool put_on_clipboard(HWND owner, const std::wstring& text) {
    size_t bytes = (text.size() + 1) * sizeof(wchar_t);
    HGLOBAL memory = GlobalAlloc(GMEM_MOVEABLE, bytes);
    if (!memory) return false;
    bool copied = false;
    if (void* to = GlobalLock(memory)) {
        memcpy(to, text.c_str(), bytes);
        GlobalUnlock(memory);
        if (open_clipboard(owner)) {
            copied = EmptyClipboard() && SetClipboardData(CF_UNICODETEXT, memory);
            CloseClipboard();
        }
    }
    if (!copied) GlobalFree(memory);  // Else it is the clipboard's now.
    return copied;
}

}  // namespace

namespace traylit_host {

void cancel_dialog() {
    if (g_dialog) g_dialog->cancel = true;
}

void close_dialog() {
    if (!g_dialog) return;
    g_dialog->cancel = true;
    if (!wait_serving_sent(g_dialog->done, kCloseWaitMs)) {
        // Stuck, for instance on a share that does not answer. It must not hold up the caller.
        give_back(g_dialog->owner);
        answer(*g_dialog, std::string());
    }
    g_dialog.reset();
}

}  // namespace traylit_host

// `extensions` holds one after another, each followed by a zero byte.
extern "C" uint32_t traylit_host_pick_files(const uint8_t* title, size_t title_len,
                                            const uint8_t* extensions, size_t extensions_len,
                                            const uint8_t* all_files, size_t all_files_len,
                                            uint32_t many) {
    try {
        auto dialog = std::make_shared<Dialog>();
        dialog->many = many != 0;
        dialog->title = to_utf16(title, title_len);
        dialog->all_files = to_utf16(all_files, all_files_len);
        size_t start = 0;
        for (size_t i = 0; i < extensions_len; ++i) {
            if (extensions[i] == 0) {
                dialog->extensions.push_back(to_utf16(extensions + start, i - start));
                start = i + 1;
            }
        }
        return open_dialog(std::move(dialog));
    } catch (...) {
        return 0;
    }
}

extern "C" uint32_t traylit_host_pick_folder(const uint8_t* title, size_t title_len,
                                             const uint8_t* start, size_t start_len) {
    try {
        auto dialog = std::make_shared<Dialog>();
        dialog->folder = true;
        dialog->title = to_utf16(title, title_len);
        dialog->start = full_path(start, start_len);
        return open_dialog(std::move(dialog));
    } catch (...) {
        return 0;
    }
}

extern "C" uint32_t traylit_host_reveal(const uint8_t* path, size_t len) {
    return show(path, len, false);
}

extern "C" uint32_t traylit_host_open_folder(const uint8_t* path, size_t len) {
    return show(path, len, true);
}

extern "C" uint32_t traylit_host_copy(const uint8_t* text, size_t len) {
    try {
        std::wstring wide = to_utf16(text, len);
        // A window of this thread's to own the clipboard: with none, Windows takes no data.
        HWND owner = CreateWindowExW(0, L"STATIC", nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr,
                                     nullptr, nullptr);
        if (!owner) return 0;
        bool copied = put_on_clipboard(owner, wide);
        DestroyWindow(owner);
        return copied;
    } catch (...) {
        return 0;
    }
}
