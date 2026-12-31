// The installed programs as Windows lists them, and starting a program through the shell. What of the list
// is shown, and what may be started, is decided in Blood.

#include "text.h"

#include <objbase.h>
#include <shellapi.h>

#include <thread>
#include <vector>

using namespace bloodtray_files;

namespace {

// Between two values, and after each program.
constexpr char kValue = '\x1f';
constexpr char kProgram = '\x1e';

void add_text(std::string& out, HKEY key, const wchar_t* name) {
    std::vector<wchar_t> text(4096);
    DWORD size = static_cast<DWORD>(text.size() * sizeof(wchar_t));
    // Windows puts in the variables of an expandable text and calls it plain then.
    if (RegGetValueW(key, nullptr, name, RRF_RT_REG_SZ, nullptr, text.data(), &size) == ERROR_SUCCESS && size >= sizeof(wchar_t)) {
        for (char c : narrow(text.data(), size / sizeof(wchar_t) - 1)) {
            if (static_cast<unsigned char>(c) >= 32) out += c;
        }
    }
    out += kValue;
}

void add_number(std::string& out, HKEY key, const wchar_t* name) {
    DWORD value = 0;
    DWORD size = sizeof value;
    if (RegGetValueW(key, nullptr, name, RRF_RT_REG_DWORD, nullptr, &value, &size) != ERROR_SUCCESS) value = 0;
    out += std::to_string(value);
    out += kValue;
}

void add_programs(std::string& out, HKEY root, REGSAM view, char source) {
    HKEY list = nullptr;
    if (RegOpenKeyExW(root, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", 0, KEY_READ | view, &list) != ERROR_SUCCESS) return;
    for (DWORD i = 0; i < 65536; ++i) {
        wchar_t code[512];
        DWORD len = 512;
        if (RegEnumKeyExW(list, i, code, &len, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break;
        HKEY key = nullptr;
        if (RegOpenKeyExW(list, code, 0, KEY_READ | view, &key) != ERROR_SUCCESS) continue;
        out += source;
        out += kValue;
        out += narrow(code, len);
        out += kValue;
        for (const wchar_t* name : {L"DisplayName", L"Publisher", L"DisplayVersion", L"InstallLocation", L"DisplayIcon", L"UninstallString", L"ParentKeyName"}) {
            add_text(out, key, name);
        }
        for (const wchar_t* name : {L"EstimatedSize", L"SystemComponent", L"NoRemove", L"WindowsInstaller"}) add_number(out, key, name);
        out += kProgram;
        RegCloseKey(key);
    }
    RegCloseKey(list);
}

}  // namespace

// Every program: which of the three lists it is in, its key, then the values in the order above.
extern "C" size_t bloodtray_files_programs(uint8_t* out, size_t room) {
    try {
        std::string answer;
        add_programs(answer, HKEY_LOCAL_MACHINE, KEY_WOW64_64KEY, '0');
        add_programs(answer, HKEY_LOCAL_MACHINE, KEY_WOW64_32KEY, '1');
        add_programs(answer, HKEY_CURRENT_USER, 0, '2');
        return give(answer, out, room);
    } catch (...) {
        return 0;
    }
}

// Opens a file, a program or an address as a double click would. Windows asks by itself where it needs an
// administrator's consent. 1 if it started.
extern "C" uint32_t bloodtray_files_open(const uint8_t* what, size_t what_len, const uint8_t* with, size_t with_len) {
    bool started = false;
    try {
        std::wstring file = wide(what, what_len);
        std::wstring args = wide(with, with_len);
        std::thread([&] {
            if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) return;
            HINSTANCE h = ShellExecuteW(nullptr, L"open", file.c_str(), args.empty() ? nullptr : args.c_str(), nullptr, SW_SHOWNORMAL);
            started = reinterpret_cast<INT_PTR>(h) > 32;
            CoUninitialize();
        }).join();
    } catch (...) {
    }
    return started;
}
