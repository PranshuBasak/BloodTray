// A still copy of the screen, the window in which the user picks an area, a window or a colour of it, and
// pictures on the clipboard. The picker shows the copy, so that what is picked cannot change meanwhile.
#include "desk.h"

#include <dwmapi.h>

#include <algorithm>
#include <atomic>
#include <memory>
#include <vector>

using namespace traylit_desk;

namespace {

constexpr wchar_t kPickerClass[] = L"TraylitDeskPicker";
// The most dots of a picture: more than sixteen screens of 3840 x 2160.
constexpr int64_t kMostDots = 160'000'000;
// How far the pointer has to go with the button down before it drags.
constexpr int kDragFrom = 4;

int width(const RECT& r) { return r.right - r.left; }
int height(const RECT& r) { return r.bottom - r.top; }
bool holds(const RECT& r, POINT p) { return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom; }
RECT both(const RECT& a, const RECT& b) {
    return {std::max(a.left, b.left), std::max(a.top, b.top), std::min(a.right, b.right), std::min(a.bottom, b.bottom)};
}
// The area from one dot to another, both of them in it.
RECT between(POINT a, POINT b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::max(a.x, b.x) + 1, std::max(a.y, b.y) + 1}; }

// Coordinates are dots of the screens, whatever the thread that calls is used to.
struct Dots {
    DPI_AWARENESS_CONTEXT old = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    ~Dots() {
        if (old) SetThreadDpiAwarenessContext(old);
    }
};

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

struct Frozen {
    RECT area{};
    std::unique_ptr<Canvas> picture;

    POINT inside(POINT p) const {
        return {std::clamp(p.x, area.left, area.right - 1) - area.left, std::clamp(p.y, area.top, area.bottom - 1) - area.top};
    }
    // Red, green and blue of the dot nearest to `p`.
    uint32_t color(POINT p) const {
        POINT at = inside(p);
        const uint8_t* dot = picture->bits + (static_cast<size_t>(at.y) * picture->w + at.x) * 4;
        return static_cast<uint32_t>(dot[2]) << 16 | static_cast<uint32_t>(dot[1]) << 8 | dot[0];
    }
};

// Copies `r` of the screens into `to`, which can be smaller.
bool copy_screen(const RECT& r, Canvas& to) {
    HDC screen = GetDC(nullptr);
    if (!screen) return false;
    bool done;
    if (to.w == width(r) && to.h == height(r)) {
        done = BitBlt(to.dc, 0, 0, to.w, to.h, screen, r.left, r.top, SRCCOPY | CAPTUREBLT) != FALSE;
    } else {
        SetStretchBltMode(to.dc, HALFTONE);
        SetBrushOrgEx(to.dc, 0, 0, nullptr);
        done = StretchBlt(to.dc, 0, 0, to.w, to.h, screen, r.left, r.top, width(r), height(r), SRCCOPY | CAPTUREBLT) != FALSE;
    }
    GdiFlush();
    ReleaseDC(nullptr, screen);
    return done;
}

BOOL CALLBACK add_screen(HMONITOR, HDC, LPRECT r, LPARAM out) {
    try {
        reinterpret_cast<std::vector<RECT>*>(out)->push_back(*r);
    } catch (...) {
        return FALSE;
    }
    return TRUE;
}

// The main one first, then from left to right.
std::vector<RECT> screens() {
    std::vector<RECT> all;
    EnumDisplayMonitors(nullptr, nullptr, add_screen, reinterpret_cast<LPARAM>(&all));
    std::sort(all.begin(), all.end(), [](const RECT& a, const RECT& b) {
        bool first = a.left == 0 && a.top == 0, second = b.left == 0 && b.top == 0;
        if (first != second) return first;
        return a.left != b.left ? a.left < b.left : a.top < b.top;
    });
    return all;
}

BOOL CALLBACK add_window(HWND window, LPARAM out) {
    DWORD cloaked = 0;
    RECT r{};
    DwmGetWindowAttribute(window, DWMWA_CLOAKED, &cloaked, sizeof cloaked);
    bool seen = IsWindowVisible(window) && !IsIconic(window) && !cloaked && !(GetWindowLongW(window, GWL_EXSTYLE) & WS_EX_TRANSPARENT) &&
                window != GetShellWindow() && SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &r, sizeof r));
    if (seen && width(r) > 40 && height(r) > 24) {
        try {
            reinterpret_cast<std::vector<RECT>*>(out)->push_back(r);
        } catch (...) {
            return FALSE;
        }
    }
    return TRUE;
}

enum class Picked : uint32_t { Nothing = 0, Area = 1, Color = 2 };

struct Picker {
    const Frozen& frozen;
    std::vector<RECT> windows;  // From the front to the back.
    std::vector<RECT> monitors;
    Canvas dim;  // The picture, darker.
    Canvas out;  // What shows.
    COLORREF accent;
    POINT at{};
    POINT from{};
    bool dragging = false;  // The button, or the space bar, has set one corner.
    bool by_keys = false;
    bool done = false;
    Picked what = Picked::Nothing;
    RECT area{};

    Picker(const Frozen& f, COLORREF color)
        : frozen(f), dim(width(f.area), height(f.area)), out(width(f.area), height(f.area)), accent(color) {
        if (!ok()) return;
        const uint8_t* bright = f.picture->bits;
        for (size_t i = 0; i < dim.size(); ++i) dim.bits[i] = static_cast<uint8_t>(bright[i] * 112 / 256);
    }
    bool ok() const { return dim.ok() && out.ok() && frozen.picture && frozen.picture->ok(); }

    RECT monitor() const {
        for (const RECT& r : monitors) {
            if (holds(r, at)) return r;
        }
        return monitors.empty() ? frozen.area : monitors[0];
    }
    // What a click, or letting go of the button, takes.
    RECT target() const {
        if (dragging) {
            RECT r = between(from, at);
            if (by_keys || width(r) > kDragFrom || height(r) > kDragFrom) return both(r, frozen.area);
        }
        for (const RECT& r : windows) {
            if (holds(r, at)) return both(r, frozen.area);
        }
        return both(monitor(), frozen.area);
    }
    void take(const RECT& r) {
        what = width(r) > 0 && height(r) > 0 ? Picked::Area : Picked::Nothing;
        area = r;
        done = true;
    }
    void move_to(POINT p) {
        at = {std::clamp(p.x, frozen.area.left, frozen.area.right - 1), std::clamp(p.y, frozen.area.top, frozen.area.bottom - 1)};
    }
    // True if the pointer has moved.
    bool key(WPARAM key, bool shift) {
        int step = shift ? 10 : 1;
        POINT to = at;
        switch (key) {
            case VK_ESCAPE: done = true; return false;
            case VK_RETURN: take(dragging ? target() : both(monitor(), frozen.area)); return false;
            case VK_SPACE:
                if (dragging) {
                    take(target());
                } else {
                    dragging = by_keys = true;
                    from = at;
                }
                return false;
            case 'C': what = Picked::Color; done = true; return false;
            case VK_LEFT: to.x -= step; break;
            case VK_RIGHT: to.x += step; break;
            case VK_UP: to.y -= step; break;
            case VK_DOWN: to.y += step; break;
            default: return false;
        }
        move_to(to);
        return true;
    }

    void frame(RECT r, HBRUSH brush, int lines) {
        for (int i = 0; i < lines; ++i) {
            FrameRect(out.dc, &r, brush);
            InflateRect(&r, 1, 1);
        }
    }
    // Draws all that shows into `out`.
    void compose() {
        const RECT& a = frozen.area;
        BitBlt(out.dc, 0, 0, out.w, out.h, dim.dc, 0, 0, SRCCOPY);
        RECT s = target();
        RECT r = {s.left - a.left, s.top - a.top, s.right - a.left, s.bottom - a.top};
        BitBlt(out.dc, r.left, r.top, width(r), height(r), frozen.picture->dc, r.left, r.top, SRCCOPY);
        HBRUSH line = CreateSolidBrush(accent);
        frame(r, line, 2);
        lens(line, width(r), height(r));
        DeleteObject(line);
    }
    // The dots around the pointer, magnified, with the size and the colour under them. It keeps to the screen
    // that the pointer is on.
    void lens(HBRUSH line, int w, int h) {
        RECT screen = monitor();
        int dots = static_cast<int>(dots_of(MonitorFromPoint(at, MONITOR_DEFAULTTONEAREST)));
        auto px = [&](int n) { return MulDiv(n, dots, 96); };
        const int cells = 15;
        int cell = px(9), side = cells * cell, card = side + px(48), away = px(22);
        int x = at.x + away, y = at.y + away;
        if (x + side > screen.right - px(8)) x = at.x - away - side;
        if (y + card > screen.bottom - px(8)) y = at.y - away - card;
        x -= frozen.area.left;
        y -= frozen.area.top;
        RECT ground = {x - 1, y - 1, x + side + 1, y + card + 1};
        HBRUSH back = CreateSolidBrush(RGB(19, 19, 22));
        FillRect(out.dc, &ground, back);
        DeleteObject(back);
        POINT middle = {at.x - frozen.area.left, at.y - frozen.area.top};
        SetStretchBltMode(out.dc, COLORONCOLOR);
        StretchBlt(out.dc, x, y, side, side, frozen.picture->dc, middle.x - cells / 2, middle.y - cells / 2, cells, cells, SRCCOPY);
        int half = cells / 2 * cell;
        RECT centre = {x + half - 1, y + half - 1, x + half + cell + 1, y + half + cell + 1};
        FrameRect(out.dc, &centre, line);
        FrameRect(out.dc, &ground, line);
        uint32_t rgb = frozen.color(at);
        wchar_t words[2][48];
        swprintf_s(words[0], L"%d \u00d7 %d", w, h);
        swprintf_s(words[1], L"#%06X  \u00b7  C", rgb);
        HFONT font = screen_font(px(14));
        HGDIOBJ old = SelectObject(out.dc, font);
        SetBkMode(out.dc, TRANSPARENT);
        SetTextColor(out.dc, RGB(247, 247, 250));
        for (int i = 0; i < 2; ++i) {
            int top = y + side + px(4) + i * px(20);
            RECT row = {x + px(6), top, x + side - px(6), top + px(20)};
            DrawTextW(out.dc, words[i], -1, &row, DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
        }
        SelectObject(out.dc, old);
        DeleteObject(font);
        GdiFlush();
    }
};

std::atomic<HWND> g_picker{nullptr};
std::atomic<bool> g_pick_over{false};  // The app ends: no picker opens any more.

LRESULT CALLBACK picker_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
    auto* p = reinterpret_cast<Picker*>(GetWindowLongPtrW(window, GWLP_USERDATA));
    if (!p) return DefWindowProcW(window, message, w, l);
    auto place = [&] { p->move_to({static_cast<short>(LOWORD(l)) + p->frozen.area.left, static_cast<short>(HIWORD(l)) + p->frozen.area.top}); };
    switch (message) {
        case WM_ERASEBKGND:
            return 1;
        case WM_SETCURSOR:
            SetCursor(LoadCursorW(nullptr, IDC_CROSS));
            return TRUE;
        case WM_PAINT: {
            PAINTSTRUCT paint;
            HDC dc = BeginPaint(window, &paint);
            p->compose();
            BitBlt(dc, 0, 0, p->out.w, p->out.h, p->out.dc, 0, 0, SRCCOPY);
            EndPaint(window, &paint);
            return 0;
        }
        case WM_MOUSEMOVE:
            place();
            InvalidateRect(window, nullptr, FALSE);
            return 0;
        case WM_LBUTTONDOWN:
            place();
            p->from = p->at;
            p->dragging = true;
            p->by_keys = false;
            SetCapture(window);
            InvalidateRect(window, nullptr, FALSE);
            return 0;
        case WM_LBUTTONUP:
            if (p->dragging) {
                place();
                ReleaseCapture();
                p->take(p->target());
            }
            return 0;
        case WM_RBUTTONUP:
        case WM_CLOSE:
        case WM_DISPLAYCHANGE:  // The copy does not fit the screens any more.
            p->done = true;
            return 0;
        case WM_KEYDOWN: {
            POINT mouse;
            bool over = GetCursorPos(&mouse) && mouse.x == p->at.x && mouse.y == p->at.y;
            if (p->key(w, GetKeyState(VK_SHIFT) < 0) && over) SetCursorPos(p->at.x, p->at.y);
            InvalidateRect(window, nullptr, FALSE);
            return 0;
        }
        case WM_TIMER:
            // Windows can refuse the keyboard to a program in the background. Escape works all the same.
            if (GetForegroundWindow() != window && GetAsyncKeyState(VK_ESCAPE) < 0) p->done = true;
            return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

Frozen* frozen_of(uint64_t handle) { return reinterpret_cast<Frozen*>(handle); }

COLORREF windows_color(uint32_t rgb) { return RGB(rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255); }

// Copies `r` of the picture out, red first, without transparency.
void copy_out(const Canvas& from, const RECT& r, uint8_t* out) {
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

}  // namespace

// Copies all screens. Returns the copy, to be freed, or 0; `area` gets its left, top, right and bottom.
extern "C" uint64_t traylit_desk_freeze(int32_t* area, size_t len) {
    if (len < 4) return 0;
    try {
        Dots dots;
        auto frozen = std::make_unique<Frozen>();
        int x = GetSystemMetrics(SM_XVIRTUALSCREEN), y = GetSystemMetrics(SM_YVIRTUALSCREEN);
        frozen->area = {x, y, x + GetSystemMetrics(SM_CXVIRTUALSCREEN), y + GetSystemMetrics(SM_CYVIRTUALSCREEN)};
        frozen->picture = std::make_unique<Canvas>(width(frozen->area), height(frozen->area));
        if (!frozen->picture->ok() || !copy_screen(frozen->area, *frozen->picture)) return 0;
        memcpy(area, &frozen->area, sizeof(RECT));
        return reinterpret_cast<uint64_t>(frozen.release());
    } catch (...) {
        return 0;
    }
}

// A copy that is not one of the screens but this picture, at `x`, `y`: for the tests.
extern "C" uint64_t traylit_desk_frozen_from(const uint8_t* rgba, size_t len, int32_t x, int32_t y, uint32_t w, uint32_t h) {
    try {
        if (w > 32767 || h > 32767 || len < static_cast<size_t>(w) * h * 4) return 0;
        auto frozen = std::make_unique<Frozen>();
        frozen->area = {x, y, x + static_cast<int>(w), y + static_cast<int>(h)};
        frozen->picture = std::make_unique<Canvas>(static_cast<int>(w), static_cast<int>(h));
        if (!frozen->picture->ok()) return 0;
        for (size_t i = 0; i < frozen->picture->size(); i += 4) {
            uint8_t* dot = frozen->picture->bits + i;
            dot[0] = rgba[i + 2], dot[1] = rgba[i + 1], dot[2] = rgba[i], dot[3] = 255;
        }
        return reinterpret_cast<uint64_t>(frozen.release());
    } catch (...) {
        return 0;
    }
}

extern "C" void traylit_desk_frozen_free(uint64_t handle) {
    delete frozen_of(handle);
}

// Copies the area out, 4 bytes a dot. False if it is not wholly in the picture, or `out` has another size.
extern "C" uint32_t traylit_desk_frozen_crop(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint8_t* out, size_t len) {
    const Frozen* f = frozen_of(handle);
    if (!f || w == 0 || h == 0 || w > 32767 || h > 32767 || len != static_cast<size_t>(w) * h * 4) return 0;
    RECT r = {x, y, x + static_cast<int>(w), y + static_cast<int>(h)};
    RECT inside = both(r, f->area);
    if (!EqualRect(&r, &inside)) return 0;
    OffsetRect(&r, -f->area.left, -f->area.top);
    copy_out(*f->picture, r, out);
    return 1;
}

// Has the user pick something of the copy. Returns 0 if that was cancelled, 1 for an area, with its left, top,
// right and bottom in `out`, 2 for a colour, with its red, green and blue as one number there, and 3 if there is
// no window for it. Blocks its thread until then. Meant for one at a time.
extern "C" uint32_t traylit_desk_pick(uint64_t handle, uint32_t accent, int32_t* out, size_t len) {
    const Frozen* f = frozen_of(handle);
    if (!f || len < 4) return 3;
    try {
        Dots dots;
        Picker picker(*f, windows_color(accent));
        if (!picker.ok()) return 3;
        EnumWindows(add_window, reinterpret_cast<LPARAM>(&picker.windows));
        picker.monitors = screens();
        POINT mouse;
        if (GetCursorPos(&mouse)) picker.move_to(mouse);
        WNDCLASSW kind{};
        kind.lpfnWndProc = picker_proc;
        kind.hInstance = GetModuleHandleW(nullptr);
        kind.lpszClassName = kPickerClass;
        RegisterClassW(&kind);
        const RECT& a = f->area;
        HWND window = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_TOPMOST, kPickerClass, nullptr, WS_POPUP, a.left, a.top, width(a), height(a),
                                      nullptr, nullptr, kind.hInstance, nullptr);
        if (!window) return 3;
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(&picker));
        g_picker = window;
        ShowWindow(window, SW_SHOW);
        SetForegroundWindow(window);
        SetFocus(window);
        SetTimer(window, 1, 40, nullptr);
        MSG message;
        if (g_pick_over) picker.done = true;
        while (!picker.done && GetMessageW(&message, nullptr, 0, 0) > 0) {
            TranslateMessage(&message);
            DispatchMessageW(&message);
        }
        g_picker = nullptr;
        SetWindowLongPtrW(window, GWLP_USERDATA, 0);
        DestroyWindow(window);
        if (picker.what == Picked::Area) memcpy(out, &picker.area, sizeof(RECT));
        if (picker.what == Picked::Color) out[0] = static_cast<int32_t>(f->color(picker.at));
        return static_cast<uint32_t>(picker.what);
    } catch (...) {
        g_picker = nullptr;
        return 3;
    }
}

// Ends the picker, if it is open, as if the user had cancelled it, and has none open any more.
extern "C" void traylit_desk_pick_stop() {
    g_pick_over = true;
    HWND window = g_picker;
    if (window) PostMessageW(window, WM_CLOSE, 0, 0);
}

// What the picker does without its window, for the tests: starts with the pointer at `x`, `y` over one window at
// `win` on one screen as large as the copy, takes the `keys`, and tells as `pick` what was picked, with 4 for
// nothing yet. If `len` is the size of the copy in dots times 4, `picture` gets what shows.
extern "C" uint32_t traylit_desk_pick_dry(uint64_t handle, uint32_t accent, int32_t x, int32_t y, const int32_t* win, size_t win_len,
                                          const uint32_t* keys, size_t key_count, int32_t* out, size_t out_len, uint8_t* picture, size_t len) {
    const Frozen* f = frozen_of(handle);
    if (!f || out_len < 4) return 3;
    try {
        Picker picker(*f, windows_color(accent));
        if (!picker.ok()) return 3;
        if (win_len == 4) picker.windows.push_back({win[0], win[1], win[2], win[3]});
        picker.monitors.push_back(f->area);
        picker.move_to({x, y});
        for (size_t i = 0; i < key_count && !picker.done; ++i) picker.key(keys[i] & 0xFF, (keys[i] & 0x100) != 0);
        if (len == picker.out.size()) {
            picker.compose();
            copy_out(picker.out, {0, 0, picker.out.w, picker.out.h}, picture);
        }
        if (!picker.done) return 4;
        if (picker.what == Picked::Area) memcpy(out, &picker.area, sizeof(RECT));
        if (picker.what == Picked::Color) out[0] = static_cast<int32_t>(f->color(picker.at));
        return static_cast<uint32_t>(picker.what);
    } catch (...) {
        return 3;
    }
}

// The left, top, right and bottom of each screen, the main one first. Returns how many there are.
extern "C" size_t traylit_desk_screens(int32_t* out, size_t len) {
    try {
        Dots dots;
        std::vector<RECT> all = screens();
        if (all.size() * 4 <= len && !all.empty()) memcpy(out, all.data(), all.size() * sizeof(RECT));
        return all.size();
    } catch (...) {
        return 0;
    }
}

// Copies this area of the screens as it is now, made to `to_w` x `to_h` dots, 4 bytes a dot.
extern "C" uint32_t traylit_desk_grab(int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t to_w, uint32_t to_h, uint8_t* out, size_t len) {
    if (w == 0 || h == 0 || w > 32767 || h > 32767 || to_w == 0 || to_h == 0 || to_w > w || to_h > h || len != static_cast<size_t>(to_w) * to_h * 4) return 0;
    try {
        Dots dots;
        Canvas canvas(static_cast<int>(to_w), static_cast<int>(to_h));
        RECT r = {x, y, x + static_cast<int>(w), y + static_cast<int>(h)};
        if (!canvas.ok() || !copy_screen(r, canvas)) return 0;
        copy_out(canvas, {0, 0, canvas.w, canvas.h}, out);
        return 1;
    } catch (...) {
        return 0;
    }
}

// A picture as the clipboard has it: the head of a bitmap, then its dots, the bottom row first. Returns how
// long it is.
extern "C" size_t traylit_desk_dib(const uint8_t* rgba, size_t len, uint32_t w, uint32_t h, uint8_t* out, size_t room) {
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
extern "C" size_t traylit_desk_read_dib(const uint8_t* dib, size_t len, uint32_t* size, size_t size_len, uint8_t* out, size_t room) {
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
extern "C" uint32_t traylit_desk_copy_image(const uint8_t* rgba, size_t len, uint32_t w, uint32_t h, const uint8_t* png, size_t png_len) {
    try {
        size_t size = traylit_desk_dib(rgba, len, w, h, nullptr, 0);
        if (size == 0) return 0;
        auto dib = std::make_shared<std::vector<uint8_t>>(size);
        traylit_desk_dib(rgba, len, w, h, dib->data(), size);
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
extern "C" size_t traylit_desk_paste_image(uint32_t* size, size_t size_len, uint8_t* out, size_t room) {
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

extern "C" uint32_t traylit_desk_copy_text(const uint8_t* text, size_t len) {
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
