// Pictures in memory that Windows can draw into and copy from.
#pragma once

#include <windows.h>

#include <stdint.h>

namespace bloodtray_desk {

// The most dots of a picture: more than sixteen screens of 3840 x 2160.
constexpr int64_t kMostDots = 160'000'000;
// A picture that Windows can draw into: 32 bits a dot, blue first, the top row first.
struct Canvas {
    HDC dc = nullptr;
    HBITMAP bitmap = nullptr;
    HGDIOBJ old = nullptr;
    uint8_t* bits = nullptr;
    int w = 0, h = 0;

    Canvas(int width, int height) : w(width), h(height) {
        if (w < 1 || h < 1 || static_cast<int64_t>(w) * h > kMostDots) return;
        BITMAPINFO info{};
        info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -h;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        dc = CreateCompatibleDC(nullptr);
        if (dc) bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, reinterpret_cast<void**>(&bits), nullptr, 0);
        if (bitmap) old = SelectObject(dc, bitmap);
    }
    Canvas(const Canvas&) = delete;
    ~Canvas() {
        if (old) SelectObject(dc, old);
        if (bitmap) DeleteObject(bitmap);
        if (dc) DeleteDC(dc);
    }
    bool ok() const { return old != nullptr; }
    size_t size() const { return static_cast<size_t>(w) * static_cast<size_t>(h) * 4; }
};

// Copies `r` of the picture out, red first, without transparency.
inline void copy_out(const Canvas& from, const RECT& r, uint8_t* out) {
    for (int y = r.top; y < r.bottom; ++y) {
        const uint8_t* dot = from.bits + (static_cast<size_t>(y) * from.w + r.left) * 4;
        for (int x = r.left; x < r.right; ++x, dot += 4, out += 4) {
            out[0] = dot[2];
            out[1] = dot[1];
            out[2] = dot[0];
            out[3] = 255;
        }
    }
}

}  // namespace bloodtray_desk
