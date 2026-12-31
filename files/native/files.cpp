// What Windows does with single files and folders for the area "files": telling two files apart, a
// move that never replaces anything, the Recycle Bin and nothing but it, and checksums.

#include "text.h"

#include <bcrypt.h>
#include <knownfolders.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shobjidl.h>

#include <memory>
#include <thread>
#include <vector>

using namespace bloodtray_files;

namespace {

HANDLE open_to_look(const std::wstring& path) {
    // A link itself and not what it leads to. A file kept online is not fetched for this.
    return CreateFileW(path.c_str(), FILE_READ_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr,
                       OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT | FILE_FLAG_BACKUP_SEMANTICS, nullptr);
}

uint64_t both(DWORD high, DWORD low) { return (static_cast<uint64_t>(high) << 32) | low; }

// Lets the shell put a thing into the Recycle Bin and stops it before it deletes one for good.
class OnlyToBin : public IFileOperationProgressSink {
public:
    bool refused = false;
    std::wstring place;

    // It lives on the stack, longer than the operation.
    ULONG STDMETHODCALLTYPE AddRef() override { return 2; }
    ULONG STDMETHODCALLTYPE Release() override { return 1; }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id, void** out) override {
        if (id == IID_IUnknown || id == IID_IFileOperationProgressSink) {
            *out = static_cast<IFileOperationProgressSink*>(this);
            return S_OK;
        }
        *out = nullptr;
        return E_NOINTERFACE;
    }
    HRESULT STDMETHODCALLTYPE PreDeleteItem(DWORD flags, IShellItem*) override {
        if (flags & TSF_DELETE_RECYCLE_IF_POSSIBLE) return S_OK;
        refused = true;
        return E_ABORT;
    }
    HRESULT STDMETHODCALLTYPE PostDeleteItem(DWORD, IShellItem*, HRESULT, IShellItem* made) override {
        PWSTR path = nullptr;
        if (made && SUCCEEDED(made->GetDisplayName(SIGDN_FILESYSPATH, &path))) {
            place = path;
            CoTaskMemFree(path);
        }
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE StartOperations() override { return S_OK; }
    HRESULT STDMETHODCALLTYPE FinishOperations(HRESULT) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PreRenameItem(DWORD, IShellItem*, LPCWSTR) override { return E_ABORT; }
    HRESULT STDMETHODCALLTYPE PostRenameItem(DWORD, IShellItem*, LPCWSTR, HRESULT, IShellItem*) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PreMoveItem(DWORD, IShellItem*, IShellItem*, LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PostMoveItem(DWORD, IShellItem*, IShellItem*, LPCWSTR, HRESULT, IShellItem*) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PreCopyItem(DWORD, IShellItem*, IShellItem*, LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PostCopyItem(DWORD, IShellItem*, IShellItem*, LPCWSTR, HRESULT, IShellItem*) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PreNewItem(DWORD, IShellItem*, LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PostNewItem(DWORD, IShellItem*, LPCWSTR, LPCWSTR, DWORD, HRESULT, IShellItem*) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE UpdateProgress(UINT, UINT) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE ResetTimer() override { return S_OK; }
    HRESULT STDMETHODCALLTYPE PauseTimer() override { return S_OK; }
    HRESULT STDMETHODCALLTYPE ResumeTimer() override { return S_OK; }
};

// 0 if the thing is in the Recycle Bin now, 1 if Windows would have deleted it for good, else 2.
uint32_t recycle(const std::wstring& path, std::wstring& place) {
    IFileOperation* operation = nullptr;
    if (FAILED(CoCreateInstance(CLSID_FileOperation, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&operation)))) return 2;
    IShellItem* item = nullptr;
    OnlyToBin watch;
    BOOL stopped = TRUE;
    const DWORD flags = FOFX_RECYCLEONDELETE | FOFX_EARLYFAILURE | FOFX_ADDUNDORECORD | FOF_NOERRORUI | FOF_SILENT |
                        FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING;
    bool done = SUCCEEDED(operation->SetOperationFlags(flags)) &&
                SUCCEEDED(SHCreateItemFromParsingName(path.c_str(), nullptr, IID_PPV_ARGS(&item))) &&
                SUCCEEDED(operation->DeleteItem(item, &watch)) && SUCCEEDED(operation->PerformOperations()) &&
                SUCCEEDED(operation->GetAnyOperationsAborted(&stopped)) && !stopped;
    if (item) item->Release();
    operation->Release();
    place = watch.place;
    if (watch.refused) return 1;
    return done && GetFileAttributesW(any_length(path).c_str()) == INVALID_FILE_ATTRIBUTES ? 0 : 2;
}

struct Sum {
    HANDLE file = INVALID_HANDLE_VALUE;
    BCRYPT_HASH_HANDLE hash = nullptr;
    std::vector<uint8_t> room;
    ~Sum() {
        if (hash) BCryptDestroyHash(hash);
        if (file != INVALID_HANDLE_VALUE) CloseHandle(file);
    }
};

}  // namespace

extern "C" uint32_t bloodtray_files_ready() { return 1; }

// For tests: the attributes that Blood gets of a thing with these attributes and this tag.
extern "C" uint32_t bloodtray_files_told(uint32_t attributes, uint32_t tag) { return told_attributes(attributes, tag); }

// What is at `path`, without following a link there: attributes, size, when it was made and changed in
// Windows' own time, and the drive's and the file's numbers. 1 if it could be read.
extern "C" uint32_t bloodtray_files_look(const uint8_t* path, size_t len, uint64_t* out, size_t count) {
    if (count < 6) return 0;
    try {
        HANDLE h = open_to_look(long_path(path, len));
        if (h == INVALID_HANDLE_VALUE) return 0;
        BY_HANDLE_FILE_INFORMATION info;
        BOOL ok = GetFileInformationByHandle(h, &info);
        FILE_ATTRIBUTE_TAG_INFO tag{};
        if (ok && (info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) &&
            !GetFileInformationByHandleEx(h, FileAttributeTagInfo, &tag, sizeof tag)) {
            tag.ReparseTag = 0;
        }
        CloseHandle(h);
        if (!ok) return 0;
        out[0] = told_attributes(info.dwFileAttributes, tag.ReparseTag);
        out[1] = info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY ? 0 : both(info.nFileSizeHigh, info.nFileSizeLow);
        out[2] = both(info.ftCreationTime.dwHighDateTime, info.ftCreationTime.dwLowDateTime);
        out[3] = both(info.ftLastWriteTime.dwHighDateTime, info.ftLastWriteTime.dwLowDateTime);
        out[4] = info.dwVolumeSerialNumber;
        out[5] = both(info.nFileIndexHigh, info.nFileIndexLow);
        return 1;
    } catch (...) {
        return 0;
    }
}

// Where `path` leads to in the end, with every link followed.
extern "C" size_t bloodtray_files_resolve(const uint8_t* path, size_t len, uint8_t* out, size_t room) {
    try {
        HANDLE h = CreateFileW(long_path(path, len).c_str(), 0, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr,
                               OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, nullptr);
        if (h == INVALID_HANDLE_VALUE) return 0;
        std::wstring full(32768, L'\0');
        DWORD n = GetFinalPathNameByHandleW(h, full.data(), static_cast<DWORD>(full.size()), FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
        CloseHandle(h);
        if (n == 0 || n >= full.size()) return 0;
        full.resize(n);
        if (full.rfind(L"\\\\?\\UNC\\", 0) == 0) {
            full = L"\\" + full.substr(7);
        } else if (full.rfind(L"\\\\?\\", 0) == 0) {
            full = full.substr(4);
        }
        return give(narrow(full), out, room);
    } catch (...) {
        return 0;
    }
}

// Moves a file or a folder on its drive. 0 if it went, 1 if something is at `to` already, else 2.
extern "C" uint32_t bloodtray_files_move(const uint8_t* from, size_t from_len, const uint8_t* to, size_t to_len) {
    try {
        // No flags: nothing is replaced, and nothing is copied to another drive.
        if (MoveFileExW(long_path(from, from_len).c_str(), long_path(to, to_len).c_str(), 0)) return 0;
    } catch (...) {
        return 2;
    }
    DWORD why = GetLastError();
    return why == ERROR_ALREADY_EXISTS || why == ERROR_FILE_EXISTS ? 1 : 2;
}

// 0 if the folder is new, 1 if there is something with its name, else 2.
extern "C" uint32_t bloodtray_files_make_dir(const uint8_t* path, size_t len) {
    try {
        if (CreateDirectoryW(long_path(path, len).c_str(), nullptr)) return 0;
        return GetLastError() == ERROR_ALREADY_EXISTS ? 1 : 2;
    } catch (...) {
        return 2;
    }
}

// Windows removes only a folder that is empty.
extern "C" uint32_t bloodtray_files_drop_empty_dir(const uint8_t* path, size_t len) {
    try {
        return RemoveDirectoryW(long_path(path, len).c_str());
    } catch (...) {
        return 0;
    }
}

// Moves a file or a folder to the Recycle Bin, never further. The first byte of `out` says how it went,
// as `recycle` does, and the rest where the thing is now.
extern "C" size_t bloodtray_files_recycle(const uint8_t* path, size_t len, uint8_t* out, size_t room) {
    std::string answer(1, '\2');
    try {
        std::wstring file = wide(path, len);
        std::wstring place;
        uint32_t went = 2;
        // The shell works on a thread of its own kind.
        std::thread([&] {
            if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) return;
            went = recycle(file, place);
            CoUninitialize();
        }).join();
        answer[0] = static_cast<char>(went);
        answer += narrow(place);
    } catch (...) {
    }
    if (answer.size() > room) answer.resize(room < 1 ? 0 : 1);
    return give(answer, out, room);
}

// How many bytes the Recycle Bin of the drive of `path` holds at most: 0 if the drive has none or the user
// has things deleted at once, and all ones if Windows has not said.
extern "C" uint64_t bloodtray_files_bin_room(const uint8_t* path, size_t len) {
    try {
        std::wstring file = wide(path, len);
        wchar_t root[MAX_PATH + 1];
        if (!GetVolumePathNameW(file.c_str(), root, MAX_PATH)) return 0;
        if (GetDriveTypeW(root) != DRIVE_FIXED) return 0;
        wchar_t volume[64];
        if (!GetVolumeNameForVolumeMountPointW(root, volume, 64)) return 0;
        std::wstring id = volume;
        size_t from = id.find(L'{');
        size_t to = id.find(L'}');
        if (from == std::wstring::npos || to == std::wstring::npos) return 0;
        std::wstring key = L"Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\" + id.substr(from, to - from + 1);
        DWORD value = 0;
        DWORD size = sizeof value;
        if (RegGetValueW(HKEY_CURRENT_USER, key.c_str(), L"NukeOnDelete", RRF_RT_REG_DWORD, nullptr, &value, &size) == 0 && value != 0) return 0;
        size = sizeof value;
        if (RegGetValueW(HKEY_CURRENT_USER, key.c_str(), L"MaxCapacity", RRF_RT_REG_DWORD, nullptr, &value, &size) != 0) return UINT64_MAX;
        return static_cast<uint64_t>(value) << 20;
    } catch (...) {
        return 0;
    }
}

// One of the folders Windows knows, by the numbers of `Place` in Blood.
extern "C" size_t bloodtray_files_folder(uint32_t kind, uint8_t* out, size_t room) {
    const KNOWNFOLDERID* ids[] = {&FOLDERID_Windows,       &FOLDERID_ProgramFilesX64, &FOLDERID_ProgramFilesX86, &FOLDERID_ProgramData,
                                  &FOLDERID_UserProfiles,  &FOLDERID_Profile,         &FOLDERID_RoamingAppData,  &FOLDERID_LocalAppData,
                                  &FOLDERID_Desktop,       &FOLDERID_Downloads};
    try {
        if (kind == 10) {
            std::wstring path(32768, L'\0');
            DWORD n = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
            path.resize(n);
            return give(narrow(path), out, room);
        }
        if (kind >= sizeof ids / sizeof *ids) return 0;
        PWSTR path = nullptr;
        std::string answer;
        if (SUCCEEDED(SHGetKnownFolderPath(*ids[kind], KF_FLAG_DONT_VERIFY, nullptr, &path))) answer = narrow(path, wcslen(path));
        CoTaskMemFree(path);
        return give(answer, out, room);
    } catch (...) {
        return 0;
    }
}

// The drives built in or plugged in: for each the number of its letter, its size and what is free on it.
extern "C" size_t bloodtray_files_drives(uint64_t* out, size_t count) {
    DWORD there = GetLogicalDrives();
    size_t used = 0;
    // A drive without a card in it must not bring up a question.
    DWORD before = 0;
    SetThreadErrorMode(SEM_FAILCRITICALERRORS, &before);
    for (uint32_t i = 0; i < 26 && used + 3 <= count; ++i) {
        if (!(there & (1u << i))) continue;
        wchar_t root[] = {static_cast<wchar_t>(L'A' + i), L':', L'\\', 0};
        UINT type = GetDriveTypeW(root);
        if (type != DRIVE_REMOVABLE && type != DRIVE_FIXED) continue;
        ULARGE_INTEGER total, free;
        if (!GetDiskFreeSpaceExW(root, nullptr, &total, &free) || total.QuadPart == 0) continue;
        out[used++] = i;
        out[used++] = total.QuadPart;
        out[used++] = free.QuadPart;
    }
    SetThreadErrorMode(before, nullptr);
    return used;
}

// A SHA-256 of a file, step by step, so that it can be given up. 0 if the file cannot be read.
extern "C" uint64_t bloodtray_files_sum_open(const uint8_t* path, size_t len) {
    try {
        auto s = std::make_unique<Sum>();
        s->file = CreateFileW(long_path(path, len).c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr,
                              OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN | FILE_FLAG_OPEN_NO_RECALL, nullptr);
        if (s->file == INVALID_HANDLE_VALUE) return 0;
        if (BCryptCreateHash(BCRYPT_SHA256_ALG_HANDLE, &s->hash, nullptr, 0, nullptr, 0, 0) < 0) return 0;
        return reinterpret_cast<uint64_t>(s.release());
    } catch (...) {
        return 0;
    }
}

// Takes in at most `most` bytes more. 1 if there can be more after them, 0 at the end, 2 if reading failed.
extern "C" uint32_t bloodtray_files_sum_step(uint64_t sum, uint32_t most) {
    Sum& s = *reinterpret_cast<Sum*>(sum);
    try {
        if (s.room.size() < most) s.room.resize(most);
    } catch (...) {
        return 2;
    }
    DWORD got = 0;
    if (!ReadFile(s.file, s.room.data(), most, &got, nullptr)) return 2;
    if (got == 0) return 0;
    return BCryptHashData(s.hash, s.room.data(), got, 0) < 0 ? 2 : 1;
}

// Ends the checksum, and gives it if `out` has 32 bytes.
extern "C" uint32_t bloodtray_files_sum_close(uint64_t sum, uint8_t* out, size_t room) {
    std::unique_ptr<Sum> s(reinterpret_cast<Sum*>(sum));
    return room >= 32 && BCryptFinishHash(s->hash, out, 32, 0) >= 0;
}
