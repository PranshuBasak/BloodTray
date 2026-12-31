// What the app asks of the Windows shell: the file and folder pickers, showing a file in Explorer,
// opening a folder and copying text. The exported functions are called from the thread that owns the
// main window. No C++ exception may leave an exported function or a thread.

#include <windows.h>
#include <shellapi.h>
#include <shlobj_core.h>
#include <shlwapi.h>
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

using namespace bloodtray_host;

namespace {

constexpr UINT kCancelPollMs = 50;     // How often an open dialog looks for a request to close.
constexpr DWORD kCloseWaitMs = 5000;   // How long stop() waits for a dialog to go.
constexpr DWORD kLookMs = 1000;        // How long to wait to learn what is at a path.
constexpr DWORD kShellMs = 2000;       // How long to wait for the shell to take a request.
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

// Runs `work` on a thread of its own and gives its result, or `otherwise` if there is none after
// `ms`; the thread then ends in its own time. Messages sent to this thread are served meanwhile.
template <class T, class Work>
T within(DWORD ms, T otherwise, Work work) {
    struct Pending {
        HANDLE done = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        T result{};
        ~Pending() {
            if (done) CloseHandle(done);
        }
    };
    auto pending = std::make_shared<Pending>();
    if (!pending->done) return otherwise;
    std::thread([pending, otherwise, work] {
        try {
            pending->result = work();
        } catch (...) {
            pending->result = otherwise;
        }
        SetEvent(pending->done);
    }).detach();
    return wait_serving_sent(pending->done, ms) ? pending->result : otherwise;
}

// The attributes of what is at `path`, a full one. INVALID_FILE_ATTRIBUTES if nothing is there, or
// if a share has not said after kLookMs.
DWORD attributes_of(const std::wstring& path) {
    return within(kLookMs, DWORD{INVALID_FILE_ATTRIBUTES},
                  [path] { return GetFileAttributesW(extended(path).c_str()); });
}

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

// Opens the folder picker in `start`, if that is a folder. It is looked for first with a limit: the
// shell would wait out the network's for a share that does not answer, and show no dialog meanwhile.
void start_in(IFileOpenDialog* open, const std::wstring& start) {
    DWORD attributes = attributes_of(start);
    if (attributes == INVALID_FILE_ATTRIBUTES || !(attributes & FILE_ATTRIBUTE_DIRECTORY)) return;
    IShellItem* raw = nullptr;
    if (FAILED(SHCreateItemFromParsingName(start.c_str(), nullptr, IID_PPV_ARGS(&raw)))) return;
    Com<IShellItem> item(raw);
    open->SetFolder(item.get());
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
    options |= FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR;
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
    // If stop() gave up waiting and answered, the window is no longer this dialog's to touch.
    if (!dialog->answered) give_back(dialog->owner);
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

// The shell's own name for `path`, to be freed with ILFree, or nullptr.
PIDLIST_ABSOLUTE item_of(const std::wstring& path) {
    PIDLIST_ABSOLUTE item = nullptr;
    return SUCCEEDED(SHParseDisplayName(path.c_str(), nullptr, &item, 0, nullptr)) ? item : nullptr;
}

// Opens the folder `path` with the program the user opens folders with. By its item ID and not by
// its name: for a name without an extension, ShellExecute would also look for name.exe or name.cmd.
bool open_by_id(const std::wstring& path) {
    PIDLIST_ABSOLUTE item = item_of(path);
    if (!item) return false;
    SHELLEXECUTEINFOW run{};
    run.cbSize = sizeof run;
    run.fMask = SEE_MASK_IDLIST | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;
    run.lpIDList = item;
    run.nShow = SW_SHOWNORMAL;
    bool taken = ShellExecuteExW(&run);
    ILFree(item);
    return taken;
}

// Whether Explorer is what opens a `kind` of folder, as it is unless another program was put in its
// place.
bool explorer_opens(const wchar_t* kind) {
    wchar_t program[1024];
    DWORD size = ARRAYSIZE(program);
    // No answer means no program of its own, as for Directory on a Windows left as it was.
    if (FAILED(AssocQueryStringW(ASSOCF_NONE, ASSOCSTR_EXECUTABLE, kind, L"open", program, &size))) {
        return true;
    }
    return _wcsicmp(PathFindFileNameW(program), L"explorer.exe") == 0;
}

// Selects `path` in a window of its folder, one already open if there is one.
bool select_in_window(const std::wstring& path) {
    PIDLIST_ABSOLUTE item = item_of(path);
    if (!item) return false;
    bool taken = SUCCEEDED(SHOpenFolderAndSelectItems(item, 0, nullptr, 0));
    ILFree(item);
    return taken;
}

// Starts Explorer itself with `path` to select, which it does whatever program opens folders. It
// reports nothing back, so that it started is all there is to know.
bool start_explorer(const std::wstring& path) {
    wchar_t windows[MAX_PATH];
    UINT length = GetWindowsDirectoryW(windows, MAX_PATH);
    std::wstring program = std::wstring(windows, length) + L"\\explorer.exe";
    // A path holds no quote mark, so all of it is read as the one name.
    std::wstring line = L"explorer.exe /select,\"" + path + L"\"";
    STARTUPINFOW startup{};
    startup.cb = sizeof startup;
    PROCESS_INFORMATION process{};
    if (!CreateProcessW(program.c_str(), line.data(), nullptr, nullptr, FALSE, 0, nullptr, nullptr,
                        &startup, &process)) {
        return false;
    }
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    return true;
}

enum class Wish { kSelect, kOpenFolder, kOpenFile };

// True if the shell took the request to open `path`, or to show it in its folder.
bool ask_shell(const std::wstring& path, Wish wish) {
    if (wish != Wish::kSelect) return open_by_id(path);
    if (explorer_opens(L"Directory") && explorer_opens(L"Folder")) return select_in_window(path);
    // With another program for folders, SHOpenFolderAndSelectItems starts that one, waits 20 s for
    // it to answer as Explorer would, fails and selects nothing. Explorer started by hand does
    // select, but given a path of MAX_PATH or more it opens some other folder, so the nearest folder
    // around the item that it can take is selected instead.
    std::wstring target = path;
    while (target.size() >= MAX_PATH) target.erase(target.find_last_of(L'\\'));
    return start_explorer(target);
}

// Looks for the path and has the shell show it, each away from this thread with a limit: a share
// that does not answer and a slow start of Explorer must not hold the caller for long.
uint32_t show(const uint8_t* text, size_t len, Wish wish) {
    try {
        std::wstring path = full_path(text, len);
        if (path.empty()) return 0;
        DWORD attributes = attributes_of(path);
        if (attributes == INVALID_FILE_ATTRIBUTES) return 0;
        bool folder = attributes & FILE_ATTRIBUTE_DIRECTORY;
        if (wish == Wish::kOpenFolder && !folder) return 0;
        if (wish == Wish::kOpenFile && folder) return 0;
        return within(kShellMs, false, [path, wish] {
            if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) {
                return false;
            }
            bool taken = ask_shell(path, wish);
            CoUninitialize();
            return taken;
        });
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

// Puts `bytes` of `data` on the clipboard as `format`. The clipboard is opened for it from a window of
// this thread's own: with none, Windows takes no data.
bool put_on_clipboard(UINT format, const void* data, size_t bytes) {
    HWND owner = CreateWindowExW(0, L"STATIC", nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
    if (!owner) return false;
    HGLOBAL memory = GlobalAlloc(GMEM_MOVEABLE, bytes);
    bool copied = false;
    if (void* to = memory ? GlobalLock(memory) : nullptr) {
        memcpy(to, data, bytes);
        GlobalUnlock(memory);
        if (open_clipboard(owner)) {
            copied = EmptyClipboard() && SetClipboardData(format, memory);
            CloseClipboard();
        }
    }
    if (memory && !copied) GlobalFree(memory);  // Else it is the clipboard's now.
    DestroyWindow(owner);
    return copied;
}

}  // namespace

namespace bloodtray_host {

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

}  // namespace bloodtray_host

// `extensions` holds one after another, each followed by a zero byte.
extern "C" uint32_t bloodtray_host_pick_files(const uint8_t* title, size_t title_len,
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

extern "C" uint32_t bloodtray_host_pick_folder(const uint8_t* title, size_t title_len,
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

extern "C" uint32_t bloodtray_host_reveal(const uint8_t* path, size_t len) {
    return show(path, len, Wish::kSelect);
}

extern "C" uint32_t bloodtray_host_open_folder(const uint8_t* path, size_t len) {
    return show(path, len, Wish::kOpenFolder);
}

extern "C" uint32_t bloodtray_host_open_file(const uint8_t* path, size_t len) {
    return show(path, len, Wish::kOpenFile);
}

extern "C" uint32_t bloodtray_host_copy(const uint8_t* text, size_t len) {
    try {
        std::wstring wide = to_utf16(text, len);
        return put_on_clipboard(CF_UNICODETEXT, wide.c_str(), (wide.size() + 1) * sizeof(wchar_t));
    } catch (...) {
        return 0;
    }
}

// `paths` holds one after another, each followed by a zero byte. They go on the clipboard as Explorer
// puts files there.
extern "C" uint32_t bloodtray_host_copy_files(const uint8_t* paths, size_t len) {
    try {
        // The zero bytes stay where they are, and one more ends the list.
        std::wstring names = to_utf16(paths, len);
        if (names.size() < 2) return 0;
        names.push_back(L'\0');
        DROPFILES head{};
        head.pFiles = sizeof head;
        head.fWide = TRUE;
        std::vector<uint8_t> data(sizeof head + names.size() * sizeof(wchar_t));
        memcpy(data.data(), &head, sizeof head);
        memcpy(data.data() + sizeof head, names.data(), names.size() * sizeof(wchar_t));
        return put_on_clipboard(CF_HDROP, data.data(), data.size());
    } catch (...) {
        return 0;
    }
}
