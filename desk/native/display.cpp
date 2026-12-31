// The colours of the displays: the curve that Windows keeps for each, the colour filter of the whole screen,
// NVIDIA's digital vibrance, and the watch that puts them back when the app is gone.
#include "desk.h"

#include <magnification.h>
#include <shellapi.h>

#include <algorithm>
#include <atomic>
#include <memory>
#include <mutex>
#include <vector>

using namespace bloodtray_desk;

namespace {

struct Attached {
    std::wstring device;
    int w;
    int h;
};

BOOL CALLBACK add_monitor(HMONITOR monitor, HDC, LPRECT, LPARAM out) {
    MONITORINFOEXW info{};
    info.cbSize = sizeof info;
    if (GetMonitorInfoW(monitor, &info)) {
        const RECT& r = info.rcMonitor;
        try {
            reinterpret_cast<std::vector<Attached>*>(out)->push_back({info.szDevice, r.right - r.left, r.bottom - r.top});
        } catch (...) {
            return FALSE;
        }
    }
    return TRUE;
}

// A device context of one display, which has the calls for its curve.
struct Context {
    HDC dc;
    explicit Context(const std::wstring& device) : dc(CreateDCW(device.c_str(), nullptr, nullptr, nullptr)) {}
    ~Context() {
        if (dc) DeleteDC(dc);
    }
};

// NVIDIA's own interface, as its Control Panel uses it. The functions are found by their numbers.
struct Vibrance {
    uint32_t version;
    int32_t current;
    int32_t least;
    int32_t most;
};
using NvEnum = int(__cdecl*)(uint32_t, intptr_t*);
using NvName = int(__cdecl*)(intptr_t, char*);
using NvGet = int(__cdecl*)(intptr_t, uint32_t, Vibrance*);
using NvSet = int(__cdecl*)(intptr_t, uint32_t, int32_t);

struct Nvidia {
    NvEnum list = nullptr;
    NvName name = nullptr;
    NvGet get = nullptr;
    NvSet set = nullptr;
    bool ready = false;

    Nvidia() {
        HMODULE library = LoadLibraryExW(L"nvapi64.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
        if (!library) return;
        auto query = reinterpret_cast<void*(__cdecl*)(uint32_t)>(GetProcAddress(library, "nvapi_QueryInterface"));
        if (!query) return;
        auto begin = reinterpret_cast<int(__cdecl*)()>(query(0x0150E828));
        if (!begin || begin() != 0) return;
        list = reinterpret_cast<NvEnum>(query(0x9ABDD40D));
        name = reinterpret_cast<NvName>(query(0x22A78B05));
        get = reinterpret_cast<NvGet>(query(0x4085DE45));
        set = reinterpret_cast<NvSet>(query(0x172409B4));
        ready = list && name && get && set;
    }
};

Nvidia& nvidia() {
    static Nvidia one;
    return one;
}

intptr_t nvidia_display(const std::string& device) {
    Nvidia& nv = nvidia();
    if (!nv.ready) return 0;
    for (uint32_t i = 0; i < 16; ++i) {
        intptr_t handle = 0;
        if (nv.list(i, &handle) != 0) return 0;
        char name[64] = {};
        if (nv.name(handle, name) != 0) continue;
        name[63] = 0;
        if (device == name) return handle;
    }
    return 0;
}

bool vibrance_of(intptr_t display, Vibrance* v) {
    *v = {};
    v->version = static_cast<uint32_t>(sizeof *v) | (1u << 16);
    return display && nvidia().get(display, 0, v) == 0 && v->most > v->least;
}

std::string text_of(const uint8_t* text, size_t len) { return std::string(reinterpret_cast<const char*>(text), len); }

struct Handle {
    HANDLE h = nullptr;
    ~Handle() {
        if (h) CloseHandle(h);
    }
};

// The event that says that the displays are to be given back, which the app and all its watches have open.
std::wstring back_name(DWORD app) { return L"Local\\BloodTrayDisplayBack-" + std::to_wstring(app); }
std::wstring ready_name(DWORD app, uint32_t number) { return L"Local\\BloodTrayDisplayWatch-" + std::to_wstring(app) + L"-" + std::to_wstring(number); }

std::mutex g_guard;  // Guards the two below.
HANDLE g_back = nullptr;
uint32_t g_guards = 0;

constexpr DWORD kReadyMs = 8000;
constexpr int kBackKey = 1;

// What a watch has open.
HANDLE g_app = nullptr;
HANDLE g_watch_back = nullptr;

}  // namespace

// The attached displays, a line for each: its device, its width and its height, with tabs between them.
extern "C" size_t bloodtray_desk_displays(uint8_t* out, size_t room) {
    try {
        std::vector<Attached> found;
        EnumDisplayMonitors(nullptr, nullptr, add_monitor, reinterpret_cast<LPARAM>(&found));
        std::sort(found.begin(), found.end(), [](const Attached& a, const Attached& b) { return a.device < b.device; });
        std::string text;
        for (const Attached& one : found) text += narrow(one.device) + "\t" + std::to_string(one.w) + "\t" + std::to_string(one.h) + "\n";
        return give(text, out, room);
    } catch (...) {
        return 0;
    }
}

// Reads the curve of a display, 768 numbers. False if it has none, as when its curve is locked.
extern "C" uint32_t bloodtray_desk_ramp(const uint8_t* device, size_t len, uint16_t* ramp, size_t room) {
    if (room < 768) return 0;
    try {
        Context c(wide(device, len));
        return c.dc && GetDeviceGammaRamp(c.dc, ramp) ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

// 0 if the display took the curve, 1 if Windows refuses it, 2 if there is no such display.
extern "C" uint32_t bloodtray_desk_set_ramp(const uint8_t* device, size_t len, const uint16_t* ramp, size_t count) {
    if (count < 768) return 1;
    try {
        Context c(wide(device, len));
        if (!c.dc) return 2;
        return SetDeviceGammaRamp(c.dc, const_cast<uint16_t*>(ramp)) ? 0 : 1;
    } catch (...) {
        return 1;
    }
}

namespace {

// The filter only answers the thread that began with it, and ends with that thread, so the one that owns the
// windows does it.
bool on_filter(MAGCOLOREFFECT matrix, bool write, MAGCOLOREFFECT* found) {
    struct Answer {
        MAGCOLOREFFECT matrix;
        std::atomic<bool> ok{false};
    };
    auto answer = std::make_shared<Answer>();
    answer->matrix = matrix;
    bool ran = on_stage([=] {
        static bool begun = MagInitialize() != FALSE;
        if (!begun) return;
        answer->ok = (write ? MagSetFullscreenColorEffect(&answer->matrix) : MagGetFullscreenColorEffect(&answer->matrix)) != FALSE;
    }, true);
    if (!ran || !answer->ok) return false;
    if (found) *found = answer->matrix;
    return true;
}

}  // namespace

// Reads the colour filter of the whole screen that this program has set, a matrix of 25 numbers.
extern "C" uint32_t bloodtray_desk_filter(float* matrix, size_t room) {
    if (room < 25) return 0;
    try {
        MAGCOLOREFFECT found{};
        if (!on_filter({}, false, &found)) return 0;
        memcpy(matrix, found.transform, sizeof found.transform);
        return 1;
    } catch (...) {
        return 0;
    }
}

extern "C" uint32_t bloodtray_desk_set_filter(const float* matrix, size_t count) {
    if (count < 25) return 0;
    try {
        MAGCOLOREFFECT wanted{};
        memcpy(wanted.transform, matrix, sizeof wanted.transform);
        return on_filter(wanted, true, nullptr) ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

// NVIDIA's vibrance of a display: what it is, the least and the most. False without NVIDIA.
extern "C" uint32_t bloodtray_desk_vibrance(const uint8_t* device, size_t len, int32_t* out, size_t room) {
    if (room < 3) return 0;
    try {
        Vibrance v;
        if (!vibrance_of(nvidia_display(text_of(device, len)), &v)) return 0;
        out[0] = v.current;
        out[1] = v.least;
        out[2] = v.most;
        return 1;
    } catch (...) {
        return 0;
    }
}

extern "C" uint32_t bloodtray_desk_set_vibrance(const uint8_t* device, size_t len, int32_t level) {
    try {
        intptr_t display = nvidia_display(text_of(device, len));
        Vibrance v;
        if (!vibrance_of(display, &v)) return 0;
        level = std::clamp(level, v.least, v.most);
        return v.current == level || nvidia().set(display, 0, level) == 0 ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

// Asks the user, by Windows' own question, to let this PC take curves of the whole range. It writes one
// value of Windows for all users.
extern "C" uint32_t bloodtray_desk_full_range() {
    try {
        wchar_t system[MAX_PATH];
        UINT n = GetSystemDirectoryW(system, MAX_PATH);
        if (n == 0 || n >= MAX_PATH) return 0;
        std::wstring program = std::wstring(system) + L"\\reg.exe";
        auto done = ShellExecuteW(nullptr, L"runas", program.c_str(),
                                  L"add \"HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\ICM\" /v GdiIcmGammaRange /t REG_DWORD /d 256 /f",
                                  nullptr, SW_HIDE);
        return reinterpret_cast<INT_PTR>(done) > 32 ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

// Starts this program once more, as the watch over the display `device`, with `arguments` before the number of
// this process, that of the watch, and the device. True once the watch has seen how the display is, so that it
// can be changed: whatever ends this process, the watch puts it back.
extern "C" uint32_t bloodtray_desk_guard(const uint8_t* arguments, size_t arguments_len, const uint8_t* device, size_t len) {
    try {
        std::lock_guard<std::mutex> lock(g_guard);
        DWORD app = GetCurrentProcessId();
        if (!g_back) g_back = CreateEventW(nullptr, TRUE, FALSE, back_name(app).c_str());
        if (!g_back) return 0;
        uint32_t number = ++g_guards;
        Handle ready;
        ready.h = CreateEventW(nullptr, TRUE, FALSE, ready_name(app, number).c_str());
        if (!ready.h) return 0;
        std::wstring program(MAX_PATH, L'\0');
        for (;;) {
            DWORD n = GetModuleFileNameW(nullptr, program.data(), static_cast<DWORD>(program.size()));
            if (n == 0) return 0;
            if (n < program.size()) {
                program.resize(n);
                break;
            }
            program.resize(program.size() * 2);
        }
        // A device is called \\.\DISPLAY1: nothing in it needs more than the quotes.
        std::wstring name = wide(device, len);
        if (name.find(L'"') != std::wstring::npos) return 0;
        std::wstring line = L"\"" + program + L"\" " + wide(arguments, arguments_len) + L" " + std::to_wstring(app) + L" " + std::to_wstring(number) + L" \"" + name + L"\"";
        STARTUPINFOW start{};
        start.cb = sizeof start;
        PROCESS_INFORMATION process{};
        // Out of the folder of the app, which it would else hold.
        wchar_t folder[MAX_PATH];
        if (GetSystemDirectoryW(folder, MAX_PATH) == 0) return 0;
        if (!CreateProcessW(program.c_str(), line.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, folder, &start, &process)) return 0;
        CloseHandle(process.hThread);
        Handle child;
        child.h = process.hProcess;
        HANDLE both[2] = {ready.h, child.h};
        return WaitForMultipleObjects(2, both, FALSE, kReadyMs) == WAIT_OBJECT_0 ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

// Whether the displays have been given back by the keys, or were asked to be.
extern "C" uint32_t bloodtray_desk_given_back() {
    std::lock_guard<std::mutex> lock(g_guard);
    return g_back && WaitForSingleObject(g_back, 0) == WAIT_OBJECT_0 ? 1 : 0;
}

// The displays are the app's again: watches that start from now on do not end at once.
extern "C" void bloodtray_desk_guard_anew() {
    std::lock_guard<std::mutex> lock(g_guard);
    if (g_back) ResetEvent(g_back);
}

// In a watch: opens the app and what they share. False if the app is gone.
extern "C" uint32_t bloodtray_desk_watch_open(uint32_t app) {
    g_app = OpenProcess(SYNCHRONIZE, FALSE, app);
    if (!g_app) return 0;
    g_watch_back = OpenEventW(SYNCHRONIZE | EVENT_MODIFY_STATE, FALSE, back_name(app).c_str());
    return g_watch_back ? 1 : 0;
}

// In a watch: tells the app that it may begin, and waits. 0 once the app is gone, 1 if the displays are to be
// given back, by Ctrl, Alt and F12 or by another watch that heard them.
extern "C" uint32_t bloodtray_desk_watch_wait(uint32_t app, uint32_t number) {
    // Only one watch gets the keys, and tells the others.
    RegisterHotKey(nullptr, kBackKey, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, VK_F12);
    {
        Handle ready;
        ready.h = OpenEventW(EVENT_MODIFY_STATE, FALSE, ready_name(app, number).c_str());
        if (!ready.h) return 0;
        SetEvent(ready.h);
    }
    HANDLE both[2] = {g_app, g_watch_back};
    for (;;) {
        DWORD woken = MsgWaitForMultipleObjects(2, both, FALSE, INFINITE, QS_ALLINPUT);
        if (woken == WAIT_OBJECT_0 + 1) return 1;
        if (woken != WAIT_OBJECT_0 + 2) return 0;
        MSG message;
        while (PeekMessageW(&message, nullptr, 0, 0, PM_REMOVE)) {
            if (message.message == WM_HOTKEY) {
                SetEvent(g_watch_back);
                return 1;
            }
            if (message.message == WM_QUIT) return 0;
            DispatchMessageW(&message);
        }
    }
}
