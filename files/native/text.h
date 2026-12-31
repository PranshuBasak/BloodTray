// Text between Blood, which has UTF-8, and Windows, which has UTF-16, and answers of any length.
#pragma once

#include <windows.h>

#include <stdint.h>
#include <string.h>
#include <string>

namespace bloodtray_files {

inline std::wstring wide(const uint8_t* text, size_t len) {
    if (len == 0) return std::wstring();
    const char* chars = reinterpret_cast<const char*>(text);
    int n = MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), nullptr, 0);
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, chars, static_cast<int>(len), out.data(), n);
    return out;
}

// `text` in UTF-8. Empty if it is no proper UTF-16, as a file name need not be.
inline std::string narrow(const wchar_t* text, size_t len) {
    if (len == 0) return std::string();
    int n = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, text, static_cast<int>(len), nullptr, 0, nullptr, nullptr);
    if (n <= 0) return std::string();
    std::string out(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, text, static_cast<int>(len), out.data(), n, nullptr, nullptr);
    return out;
}

inline std::string narrow(const std::wstring& text) { return narrow(text.data(), text.size()); }

// Copies `answer` to `out` if it fits, and says how long it is.
inline size_t give(const std::string& answer, uint8_t* out, size_t room) {
    if (!answer.empty() && answer.size() <= room) memcpy(out, answer.data(), answer.size());
    return answer.size();
}

// `path` as Windows takes it at any length.
inline std::wstring any_length(const std::wstring& path) {
    if (path.rfind(L"\\\\", 0) == 0) return path.rfind(L"\\\\?\\", 0) == 0 ? path : L"\\\\?\\UNC" + path.substr(1);
    return L"\\\\?\\" + path;
}

// Set beside the attributes of Windows for what OneDrive and its like keep in step with the internet. Windows
// itself has no attribute there.
constexpr uint32_t kOnline = 0x80000000u;

// `attributes` of a thing with the reparse tag `tag`, told so that only what can lead somewhere else is still
// a link. A folder of OneDrive has such a tag too, but it is the folder that it looks like.
inline uint32_t told_attributes(uint32_t attributes, uint32_t tag) {
    if (!(attributes & FILE_ATTRIBUTE_REPARSE_POINT) || (tag & 0xFFFF0FFFu) != 0x9000001Au) return attributes;
    return (attributes & ~static_cast<uint32_t>(FILE_ATTRIBUTE_REPARSE_POINT)) | kOnline;
}

inline std::wstring long_path(const uint8_t* path, size_t len) { return any_length(wide(path, len)); }

}  // namespace bloodtray_files
