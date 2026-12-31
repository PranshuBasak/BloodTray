// What Windows does with files: the Recycle Bin, and a move that never replaces anything.

#include "text.h"

#include <shobjidl.h>
#include <stdint.h>
#include <string>
#include <thread>

namespace {

bool recycle(const std::wstring& path) {
    IFileOperation* operation = nullptr;
    if (FAILED(CoCreateInstance(CLSID_FileOperation, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&operation)))) return false;
    IShellItem* item = nullptr;
    BOOL stopped = TRUE;
    // Only the Recycle Bin will do. If a file cannot go there, Windows asks before it deletes it.
    const DWORD flags = FOFX_RECYCLEONDELETE | FOFX_EARLYFAILURE | FOFX_ADDUNDORECORD | FOF_NOERRORUI | FOF_SILENT |
                        FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING;
    bool done = SUCCEEDED(operation->SetOperationFlags(flags)) &&
                SUCCEEDED(SHCreateItemFromParsingName(path.c_str(), nullptr, IID_PPV_ARGS(&item))) &&
                SUCCEEDED(operation->DeleteItem(item, nullptr)) && SUCCEEDED(operation->PerformOperations()) &&
                SUCCEEDED(operation->GetAnyOperationsAborted(&stopped)) && !stopped;
    if (item) item->Release();
    operation->Release();
    return done && GetFileAttributesW(path.c_str()) == INVALID_FILE_ATTRIBUTES;
}

// `path` as Windows takes it at any length.
std::wstring any_length(const std::wstring& path) {
    if (path.rfind(L"\\\\", 0) == 0) return path.rfind(L"\\\\?\\", 0) == 0 ? path : L"\\\\?\\UNC" + path.substr(1);
    return L"\\\\?\\" + path;
}

}  // namespace

// Moves the file at the whole path `path` to the Recycle Bin. 1 if it went.
extern "C" uint32_t bloodtray_vision_trash(const uint8_t* path, size_t len) {
    bool done = false;
    try {
        std::wstring file = bloodtray_vision::wide(path, len);
        // The shell works on a thread of its own kind.
        std::thread([&] {
            if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) return;
            done = recycle(file);
            CoUninitialize();
        }).join();
    } catch (...) {
    }
    return done;
}

// Moves a file on its drive. 0 if it went, 1 if something is at `to` already, else 2.
extern "C" uint32_t bloodtray_vision_move(const uint8_t* from, size_t from_len, const uint8_t* to, size_t to_len) {
    try {
        if (MoveFileExW(any_length(bloodtray_vision::wide(from, from_len)).c_str(),
                        any_length(bloodtray_vision::wide(to, to_len)).c_str(), 0)) {
            return 0;
        }
    } catch (...) {
        return 2;
    }
    DWORD why = GetLastError();
    return why == ERROR_ALREADY_EXISTS || why == ERROR_FILE_EXISTS ? 1 : 2;
}
