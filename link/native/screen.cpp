// Pictures of a display for the phone that is a second screen: made smaller, with the pointer on them,
// as JPEG. Nothing is kept: each picture is only in the memory of the call.
#include "common.h"
#include <wincodec.h>
#include <wrl/client.h>
#include <vector>

using Microsoft::WRL::ComPtr;

namespace {
struct Context {
    HDC dc = nullptr;
    HBITMAP bitmap = nullptr;
    HGDIOBJ before = nullptr;
    void* bits = nullptr;
    Context(int w, int h) {
        BITMAPINFO info{};
        info.bmiHeader.biSize = sizeof(info.bmiHeader);
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -h;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        dc = CreateCompatibleDC(nullptr);
        if (dc) bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &bits, nullptr, 0);
        if (bitmap) before = SelectObject(dc, bitmap);
    }
    ~Context() {
        if (before) SelectObject(dc, before);
        if (bitmap) DeleteObject(bitmap);
        if (dc) DeleteDC(dc);
    }
    Context(const Context&) = delete;
    Context& operator=(const Context&) = delete;
};

BOOL CALLBACK note(HMONITOR monitor, HDC, LPRECT, LPARAM to) {
    MONITORINFOEXW info{};
    info.cbSize = sizeof(info);
    if (GetMonitorInfoW(monitor, &info)) {
        const RECT& r = info.rcMonitor;
        auto& text = *reinterpret_cast<std::string*>(to);
        for (const long n : {r.left, r.top, r.right - r.left, r.bottom - r.top}) text += std::to_string(n) + "\t";
        text += std::string(info.dwFlags & MONITORINFOF_PRIMARY ? "1" : "0") + "\t" + plain(narrow(info.szDevice)) + "\n";
    }
    return TRUE;
}

void draw_pointer(HDC to, int left, int top, double scale) {
    CURSORINFO pointer{};
    pointer.cbSize = sizeof(pointer);
    ICONINFO icon{};
    if (!GetCursorInfo(&pointer) || !(pointer.flags & CURSOR_SHOWING) || !GetIconInfo(pointer.hCursor, &icon)) return;
    const int x = static_cast<int>((pointer.ptScreenPos.x - static_cast<int>(icon.xHotspot) - left) * scale);
    const int y = static_cast<int>((pointer.ptScreenPos.y - static_cast<int>(icon.yHotspot) - top) * scale);
    const int w = static_cast<int>(GetSystemMetrics(SM_CXCURSOR) * scale), h = static_cast<int>(GetSystemMetrics(SM_CYCURSOR) * scale);
    DrawIconEx(to, x, y, pointer.hCursor, w, h, 0, nullptr, DI_NORMAL);
    if (icon.hbmColor) DeleteObject(icon.hbmColor);
    if (icon.hbmMask) DeleteObject(icon.hbmMask);
}

bool as_jpeg(const void* bits, int w, int h, float quality, std::vector<uint8_t>& out) {
    const Apartment com;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IStream> stream;
    ComPtr<IWICBitmapEncoder> encoder;
    ComPtr<IWICBitmapFrameEncode> frame;
    ComPtr<IPropertyBag2> options;
    ComPtr<IWICBitmap> bitmap;
    ComPtr<IWICFormatConverter> converted;
    if (!com.ok() || FAILED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory))) ||
        FAILED(CreateStreamOnHGlobal(nullptr, TRUE, &stream)) || FAILED(factory->CreateEncoder(GUID_ContainerFormatJpeg, nullptr, &encoder)) ||
        FAILED(encoder->Initialize(stream.Get(), WICBitmapEncoderNoCache)) || FAILED(encoder->CreateNewFrame(&frame, &options))) return false;
    PROPBAG2 name{};
    wchar_t what[] = L"ImageQuality";
    name.pstrName = what;
    VARIANT value{};
    value.vt = VT_R4;
    value.fltVal = quality;
    WICPixelFormatGUID kind = GUID_WICPixelFormat24bppBGR;
    const UINT stride = static_cast<UINT>(w) * 4;
    if (FAILED(options->Write(1, &name, &value)) || FAILED(frame->Initialize(options.Get())) ||
        FAILED(frame->SetSize(static_cast<UINT>(w), static_cast<UINT>(h))) || FAILED(frame->SetPixelFormat(&kind)) ||
        FAILED(factory->CreateBitmapFromMemory(static_cast<UINT>(w), static_cast<UINT>(h), GUID_WICPixelFormat32bppBGR, stride, stride * static_cast<UINT>(h),
                                               static_cast<BYTE*>(const_cast<void*>(bits)), &bitmap)) ||
        FAILED(factory->CreateFormatConverter(&converted)) ||
        FAILED(converted->Initialize(bitmap.Get(), kind, WICBitmapDitherTypeNone, nullptr, 0, WICBitmapPaletteTypeCustom)) ||
        FAILED(frame->WriteSource(converted.Get(), nullptr)) || FAILED(frame->Commit()) || FAILED(encoder->Commit())) return false;
    HGLOBAL memory = nullptr;
    STATSTG about{};
    if (FAILED(GetHGlobalFromStream(stream.Get(), &memory)) || FAILED(stream->Stat(&about, STATFLAG_NONAME))) return false;
    const auto* from = static_cast<const uint8_t*>(GlobalLock(memory));
    if (!from) return false;
    out.assign(from, from + about.cbSize.QuadPart);
    GlobalUnlock(memory);
    return true;
}
}  // namespace

// The displays: left, top, width, height, 1 for the main one, and the name of Windows.
extern "C" uint64_t bloodtray_link_screens(uint8_t* out, size_t room) {
    std::string text;
    EnumDisplayMonitors(nullptr, nullptr, note, reinterpret_cast<LPARAM>(&text));
    return give(text, out, room);
}

// A JPEG of this part of the desktop, or, for the tests, of the `window` of this process, at most `most` dots wide and high. Gives how
// long it is, 0 if it shows what the one with the mark `seen` did, and -1 if there is none.
extern "C" int64_t bloodtray_link_picture(uint64_t window, int32_t left, int32_t top, int32_t width, int32_t height, uint32_t most, uint32_t quality,
                                        uint64_t* seen, uint8_t* out, size_t room) {
    if (width < 1 || height < 1 || width > 32768 || height > 32768 || !most) return -1;
    const double longest = width > height ? width : height, scale = longest > most ? most / longest : 1.0;
    const int w = static_cast<int>(width * scale + 0.5) > 0 ? static_cast<int>(width * scale + 0.5) : 1;
    const int h = static_cast<int>(height * scale + 0.5) > 0 ? static_cast<int>(height * scale + 0.5) : 1;
    const Context shot(w, h);
    if (!shot.before) return -1;
    SetStretchBltMode(shot.dc, HALFTONE);
    SetBrushOrgEx(shot.dc, 0, 0, nullptr);
    if (window) {
        const Context whole(width, height);
        const auto handle = reinterpret_cast<HWND>(static_cast<uintptr_t>(window));
        if (!whole.before || !IsWindow(handle)) return -1;
        SendMessageW(handle, WM_PRINT, reinterpret_cast<WPARAM>(whole.dc), PRF_CLIENT | PRF_ERASEBKGND);
        if (!StretchBlt(shot.dc, 0, 0, w, h, whole.dc, 0, 0, width, height, SRCCOPY)) return -1;
    } else {
        const HDC desktop = GetDC(nullptr);
        const bool good = desktop && StretchBlt(shot.dc, 0, 0, w, h, desktop, left, top, width, height, SRCCOPY | CAPTUREBLT);
        if (desktop) ReleaseDC(nullptr, desktop);
        if (!good) return -1;
        draw_pointer(shot.dc, left, top, scale);
    }
    GdiFlush();
    const auto* dots = static_cast<const uint32_t*>(shot.bits);
    uint64_t mark = 14695981039346656037ull;
    for (size_t i = 0, count = static_cast<size_t>(w) * static_cast<size_t>(h); i < count; ++i) mark = (mark ^ (dots[i] & 0xffffff)) * 1099511628211ull;
    if (mark == *seen) return 0;
    std::vector<uint8_t> jpeg;
    if (!as_jpeg(shot.bits, w, h, static_cast<float>(quality < 100 ? quality : 100) / 100.0f, jpeg) || jpeg.size() > room) return -1;
    *seen = mark;
    memcpy(out, jpeg.data(), jpeg.size());
    return static_cast<int64_t>(jpeg.size());
}

// For the tests: a window that is never shown, with the text `words` in it, or the end of `window`.
extern "C" uint64_t bloodtray_link_trial_window(uint64_t window, const uint8_t* words, size_t length, int32_t width, int32_t height) {
    if (window) {
        DestroyWindow(reinterpret_cast<HWND>(static_cast<uintptr_t>(window)));
        return 0;
    }
    const std::wstring text = wide(words, length);
    return static_cast<uint64_t>(reinterpret_cast<uintptr_t>(CreateWindowExW(0, L"STATIC", text.c_str(), WS_POPUP, 0, 0, width, height, nullptr, nullptr, nullptr, nullptr)));
}
