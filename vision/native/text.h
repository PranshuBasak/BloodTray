// Text between Blood, which has UTF-8, and Windows, which has UTF-16.
#pragma once

#include <windows.h>

#include <stdint.h>
#include <string>

namespace bloodtray_vision {

inline std::wstring wide(const uint8_t* text, size_t len) {
    if (len == 0) return std::wstring();
    const char* chars = reinterpret_cast<const char*>(text);
    int n = MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), nullptr, 0);
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), out.data(), n);
    return out;
}

}  // namespace bloodtray_vision
