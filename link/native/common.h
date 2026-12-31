// What the files of the shim share: COM for the length of a call, and texts of Windows as UTF-8.
#pragma once
#include <winsock2.h>
#include <windows.h>
#include <objbase.h>
#include <cstdint>
#include <cstring>
#include <string>

struct Apartment {
    HRESULT result = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    // A thread that is already in another apartment can still ask.
    bool ok() const { return SUCCEEDED(result) || result == RPC_E_CHANGED_MODE; }
    Apartment() = default;
    ~Apartment() { if (SUCCEEDED(result)) CoUninitialize(); }
    Apartment(const Apartment&) = delete;
    Apartment& operator=(const Apartment&) = delete;
};

struct Handle {
    HANDLE h = nullptr;
    Handle() = default;
    explicit Handle(HANDLE handle) : h(handle) {}
    ~Handle() { close(); }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
    explicit operator bool() const { return h && h != INVALID_HANDLE_VALUE; }
    void close() {
        if (h && h != INVALID_HANDLE_VALUE) CloseHandle(h);
        h = nullptr;
    }
};

inline std::wstring wide(const uint8_t* text, size_t length) {
    if (!length || length > 1 << 20) return {};
    const int size = MultiByteToWideChar(CP_UTF8, 0, reinterpret_cast<const char*>(text), static_cast<int>(length), nullptr, 0);
    std::wstring out(static_cast<size_t>(size), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, reinterpret_cast<const char*>(text), static_cast<int>(length), out.data(), size);
    return out;
}

inline std::string narrow(const wchar_t* text, size_t length) {
    if (!length || length > 1 << 24) return {};
    const int size = WideCharToMultiByte(CP_UTF8, 0, text, static_cast<int>(length), nullptr, 0, nullptr, nullptr);
    std::string out(static_cast<size_t>(size), '\0');
    WideCharToMultiByte(CP_UTF8, 0, text, static_cast<int>(length), out.data(), size, nullptr, nullptr);
    return out;
}

inline std::string narrow(const wchar_t* text) { return text ? narrow(text, wcslen(text)) : std::string(); }

// A name in a list whose lines and columns are cut at these characters.
inline std::string plain(std::string text) {
    for (auto& c : text)
        if (static_cast<unsigned char>(c) < ' ') c = ' ';
    return text;
}

// Hands `text` over as far as there is room, and says how long it is.
inline uint64_t give(const std::string& text, uint8_t* out, size_t room) {
    if (text.size() <= room) memcpy(out, text.data(), text.size());
    return text.size();
}
