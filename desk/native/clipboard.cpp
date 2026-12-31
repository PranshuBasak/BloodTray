// Pictures and texts on the clipboard.
#include "canvas.h"
#include "desk.h"

#include <atomic>
#include <memory>
#include <vector>

using namespace bloodtray_desk;

// A picture as the clipboard has it: the head of a bitmap, then its dots, the bottom row first. Returns how
// long it is.
extern "C" size_t bloodtray_desk_dib(const uint8_t* rgba, size_t len, uint32_t w, uint32_t h, uint8_t* out, size_t room) {
    if (w == 0 || h == 0 || w > 32767 || h > 32767 || len < static_cast<size_t>(w) * h * 4) return 0;
    size_t size = sizeof(BITMAPINFOHEADER) + static_cast<size_t>(w) * h * 4;
    if (room < size) return size;
    BITMAPINFOHEADER head{};
    head.biSize = sizeof head;
    head.biWidth = static_cast<LONG>(w);
    head.biHeight = static_cast<LONG>(h);
    head.biPlanes = 1;
    head.biBitCount = 32;
    head.biSizeImage = static_cast<DWORD>(size - sizeof head);
    memcpy(out, &head, sizeof head);
    out += sizeof head;
    for (uint32_t row = h; row-- > 0;) {
        const uint8_t* dot = rgba + static_cast<size_t>(row) * w * 4;
        for (uint32_t x = 0; x < w; ++x, dot += 4, out += 4) out[0] = dot[2], out[1] = dot[1], out[2] = dot[0], out[3] = 255;
    }
    return size;
}

namespace {

// The dots of a bitmap of the clipboard, whatever its kind, 4 bytes each and red first. Empty if it is damaged.
std::vector<uint8_t> dots_of_dib(const uint8_t* dib, size_t len, uint32_t* w, uint32_t* h) {
    BITMAPINFOHEADER head;
    if (len < sizeof head) return {};
    memcpy(&head, dib, sizeof head);
    int64_t across = head.biWidth, down = head.biHeight < 0 ? -static_cast<int64_t>(head.biHeight) : head.biHeight;
    bool known = head.biCompression == BI_RGB || head.biCompression == BI_BITFIELDS;
    int bits = head.biBitCount;
    if (head.biSize < sizeof head || head.biSize > len || !known || across < 1 || down < 1 || across > 32767 || down > 32767 || across * down > kMostDots) return {};
    if (bits != 1 && bits != 4 && bits != 8 && bits != 16 && bits != 24 && bits != 32) return {};
    if (head.biClrUsed > 256) return {};
    size_t colors = bits <= 8 ? (head.biClrUsed ? head.biClrUsed : size_t(1) << bits) * 4 : head.biClrUsed * 4;
    if (head.biCompression == BI_BITFIELDS && head.biSize == sizeof head) colors += 12;
    size_t start = head.biSize + colors;
    size_t row = (static_cast<size_t>(across) * bits + 31) / 32 * 4;
    if (start > len || len - start < row * static_cast<size_t>(down)) return {};
    Canvas canvas(static_cast<int>(across), static_cast<int>(down));
    if (!canvas.ok()) return {};
    // The head has to lie as Windows wants it, which a slice of bytes need not.
    std::vector<uint32_t> aligned((start + 3) / 4);
    memcpy(aligned.data(), dib, start);
    int done = StretchDIBits(canvas.dc, 0, 0, canvas.w, canvas.h, 0, 0, canvas.w, canvas.h, dib + start,
                             reinterpret_cast<const BITMAPINFO*>(aligned.data()), DIB_RGB_COLORS, SRCCOPY);
    GdiFlush();
    if (done == 0) return {};
    std::vector<uint8_t> out(canvas.size());
    copy_out(canvas, {0, 0, canvas.w, canvas.h}, out.data());
    *w = static_cast<uint32_t>(across);
    *h = static_cast<uint32_t>(down);
    return out;
}

bool open_clipboard(HWND owner) {
    for (int i = 0; i < 10; ++i) {
        if (OpenClipboard(owner)) return true;
        Sleep(20);
    }
    return false;
}

HGLOBAL global_of(const uint8_t* data, size_t len) {
    HGLOBAL block = GlobalAlloc(GMEM_MOVEABLE, len);
    if (!block) return nullptr;
    void* there = GlobalLock(block);
    if (!there) {
        GlobalFree(block);
        return nullptr;
    }
    memcpy(there, data, len);
    GlobalUnlock(block);
    return block;
}

// Empties the clipboard and has `put` fill it, by the thread that has windows: what is there needs an owner.
void put_on_clipboard(std::function<void()> put) {
    on_stage([=] {
        HWND owner = CreateWindowExW(0, L"STATIC", nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
        if (owner && open_clipboard(owner)) {
            EmptyClipboard();
            put();
            CloseClipboard();
        }
        if (owner) DestroyWindow(owner);
    }, true);
}

}  // namespace

// Reads a bitmap as the clipboard has it. Returns how many bytes its dots take, 0 if it is damaged.
extern "C" size_t bloodtray_desk_read_dib(const uint8_t* dib, size_t len, uint32_t* size, size_t size_len, uint8_t* out, size_t room) {
    if (size_len < 2) return 0;
    try {
        std::vector<uint8_t> dots = dots_of_dib(dib, len, &size[0], &size[1]);
        if (!dots.empty() && dots.size() <= room) memcpy(out, dots.data(), dots.size());
        return dots.size();
    } catch (...) {
        return 0;
    }
}

// Puts a picture on the clipboard, as a bitmap and as the PNG that is given.
extern "C" uint32_t bloodtray_desk_copy_image(const uint8_t* rgba, size_t len, uint32_t w, uint32_t h, const uint8_t* png, size_t png_len) {
    try {
        size_t size = bloodtray_desk_dib(rgba, len, w, h, nullptr, 0);
        if (size == 0) return 0;
        auto dib = std::make_shared<std::vector<uint8_t>>(size);
        bloodtray_desk_dib(rgba, len, w, h, dib->data(), size);
        auto file = std::make_shared<std::vector<uint8_t>>(png, png + png_len);
        auto done = std::make_shared<std::atomic<bool>>(false);
        put_on_clipboard([=] {
            HGLOBAL block = global_of(dib->data(), dib->size());
            bool put = block && SetClipboardData(CF_DIB, block);
            if (block && !put) GlobalFree(block);
            HGLOBAL second = file->empty() ? nullptr : global_of(file->data(), file->size());
            if (second && !SetClipboardData(RegisterClipboardFormatW(L"PNG"), second)) GlobalFree(second);
            *done = put;
        });
        return *done ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

namespace {
std::vector<uint8_t> g_pasted;  // The dots that the last call below read, for the next one with more room.
uint32_t g_pasted_size[2];
}  // namespace

// Reads the picture on the clipboard: how many bytes its dots take, 0 if there is none. With too little room it
// has to be called again, by the same thread, for what it found. Meant for a press of the user's on Paste.
extern "C" size_t bloodtray_desk_paste_image(uint32_t* size, size_t size_len, uint8_t* out, size_t room) {
    if (size_len < 2) return 0;
    try {
        if (room == 0 || g_pasted.empty()) {
            g_pasted.clear();
            if (!open_clipboard(nullptr)) return 0;
            if (HANDLE data = GetClipboardData(CF_DIB)) {
                if (const void* there = GlobalLock(data)) {
                    try {
                        g_pasted = dots_of_dib(static_cast<const uint8_t*>(there), GlobalSize(data), &g_pasted_size[0], &g_pasted_size[1]);
                    } catch (...) {
                        g_pasted.clear();
                    }
                    GlobalUnlock(data);
                }
            }
            CloseClipboard();
        }
        size[0] = g_pasted_size[0];
        size[1] = g_pasted_size[1];
        size_t length = g_pasted.size();
        if (length != 0 && length <= room) {
            memcpy(out, g_pasted.data(), length);
            std::vector<uint8_t>().swap(g_pasted);
        }
        return length;
    } catch (...) {
        return 0;
    }
}

extern "C" uint32_t bloodtray_desk_copy_text(const uint8_t* text, size_t len) {
    try {
        auto words = std::make_shared<std::wstring>(wide(text, len));
        auto done = std::make_shared<std::atomic<bool>>(false);
        put_on_clipboard([=] {
            HGLOBAL block = global_of(reinterpret_cast<const uint8_t*>(words->c_str()), (words->size() + 1) * sizeof(wchar_t));
            bool put = block && SetClipboardData(CF_UNICODETEXT, block);
            if (block && !put) GlobalFree(block);
            *done = put;
        });
        return *done ? 1 : 0;
    } catch (...) {
        return 0;
    }
}
