// What Blood calls for the area "record". The service is in record.blood, which says what each is for.
//
// Numbers come and go in lists of 64 bits, text as UTF-8. Nothing throws out of here, and what fails says so
// with a negative number: one of `Failure`, or an HRESULT.
#include "save.h"

#include <dwmapi.h>
#include <winrt/base.h>

#include <algorithm>
#include <cstdio>
#include <cstring>

namespace bloodtray_record {

long long ticks() {
    static const long long rate = [] { LARGE_INTEGER f; QueryPerformanceFrequency(&f); return f.QuadPart; }();
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return t.QuadPart / rate * 10000000 + t.QuadPart % rate * 10000000 / rate;
}

std::wstring wide(const uint8_t* text, uint64_t len) {
    std::wstring out;
    if (!len || len > INT_MAX) return out;
    out.resize(size_t(MultiByteToWideChar(CP_UTF8, 0, reinterpret_cast<const char*>(text), int(len), nullptr, 0)));
    MultiByteToWideChar(CP_UTF8, 0, reinterpret_cast<const char*>(text), int(len), out.data(), int(out.size()));
    return out;
}

std::string narrow(const std::wstring& text) {
    std::string out;
    if (text.empty()) return out;
    out.resize(size_t(WideCharToMultiByte(CP_UTF8, 0, text.data(), int(text.size()), nullptr, 0, nullptr, nullptr)));
    WideCharToMultiByte(CP_UTF8, 0, text.data(), int(text.size()), out.data(), int(out.size()), nullptr, nullptr);
    return out;
}

bool has_media_foundation() {
    static const bool has = LoadLibraryExW(L"mfplat.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32) &&
                            LoadLibraryExW(L"mfreadwrite.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
    return has;
}

namespace {

// A source with its encoder, and the packets that are still wanted.
struct Capture {
    Desktop* desktop = nullptr;
    std::deque<std::shared_ptr<const Packet>> packets;
    uint64_t first = 0;  // The number of the first of them.
    ~Capture() { if (desktop) close_desktop(desktop); }
};

template <class F> int32_t guarded(F f) noexcept {
    try { return f(); } catch (int e) { return e < 0 ? e : -1; } catch (...) {
        // C++/WinRT has its own.
        try { throw; } catch (winrt::hresult_error const& e) { return int32_t(e.code()); } catch (...) { return -1; }
    }
}

uint64_t give(const std::string& text, uint8_t* out, uint64_t room) {
    if (!text.empty() && text.size() <= room) memcpy(out, text.data(), text.size());
    return text.size();
}

struct Shown { HWND window; std::wstring title; };

bool cloaked(HWND w) {
    DWORD hidden = 0;
    DwmGetWindowAttribute(w, DWMWA_CLOAKED, &hidden, sizeof(hidden));
    return hidden != 0;
}

// Windows of other programs that can be recorded, the front one first.
std::vector<Shown> open_windows() {
    std::vector<Shown> list;
    EnumWindows([](HWND w, LPARAM to) -> BOOL {
        DWORD pid = 0;
        GetWindowThreadProcessId(w, &pid);
        if (pid == GetCurrentProcessId() || !IsWindowVisible(w) || GetWindowLongW(w, GWL_EXSTYLE) & WS_EX_TOOLWINDOW || cloaked(w)) return TRUE;
        wchar_t title[256]{};
        const int n = GetWindowTextW(w, title, 256);
        if (n > 0 && wcscmp(title, L"Program Manager")) reinterpret_cast<std::vector<Shown>*>(to)->push_back({w, std::wstring(title, n)});
        return TRUE;
    }, reinterpret_cast<LPARAM>(&list));
    return list;
}

std::string path_of(HWND window) {
    DWORD pid = 0;
    if (!window || !GetWindowThreadProcessId(window, &pid) || pid == GetCurrentProcessId()) return {};
    HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!process) return {};
    wchar_t path[1024];
    DWORD size = 1024;
    const bool ok = QueryFullProcessImageNameW(process, 0, path, &size) != 0;
    CloseHandle(process);
    return ok ? narrow(std::wstring(path, size)) : std::string();
}

std::vector<MONITORINFOEXW> monitors() {
    std::vector<MONITORINFOEXW> list;
    EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR m, HDC, RECT*, LPARAM to) -> BOOL {
        MONITORINFOEXW info{};
        info.cbSize = sizeof(info);
        // One that has just gone keeps its number, so that the others keep theirs.
        GetMonitorInfoW(m, &info);
        reinterpret_cast<std::vector<MONITORINFOEXW>*>(to)->push_back(info);
        return TRUE;
    }, reinterpret_cast<LPARAM>(&list));
    return list;
}

bool fills_monitor(HWND front, HWND window, unsigned monitor) {
    if (!front || front == GetShellWindow() || front == GetDesktopWindow() || IsIconic(front) || (window && front != window)) return false;
    RECT r;
    MONITORINFO info{};
    info.cbSize = sizeof(info);
    if (!GetWindowRect(front, &r) || !GetMonitorInfoW(MonitorFromWindow(front, MONITOR_DEFAULTTONULL), &info)) return false;
    const RECT& m = info.rcMonitor;
    if (std::abs(r.left - m.left) > 2 || std::abs(r.top - m.top) > 2 || std::abs(r.right - m.right) > 2 || std::abs(r.bottom - m.bottom) > 2) return false;
    if (window) return true;
    const auto list = monitors();
    return monitor < list.size() && list[monitor].rcMonitor.left == m.left && list[monitor].rcMonitor.top == m.top;
}

}  // namespace
}  // namespace bloodtray_record

using namespace bloodtray_record;

extern "C" uint32_t bloodtray_record_ready() { return has_media_foundation() ? 2 : 1; }

extern "C" int64_t bloodtray_record_now() { return ticks(); }

extern "C" void bloodtray_record_wait(int64_t until) {
    static thread_local struct Timer {
        HANDLE handle = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
        ~Timer() { if (handle) CloseHandle(handle); }
    } timer;
    const long long left = std::min<long long>(until - ticks(), 10000000);
    if (left <= 0) return;
    LARGE_INTEGER due;
    due.QuadPart = -left;
    if (timer.handle && SetWaitableTimer(timer.handle, &due, 0, nullptr, nullptr, FALSE)) WaitForSingleObject(timer.handle, 2000);
    else Sleep(DWORD(left / 10000));
}

extern "C" uint64_t bloodtray_record_sources(uint32_t kind, uint8_t* out, uint64_t room) {
    std::string lines;
    guarded([&] {
        if (kind == 0) {
            for (auto& m : monitors())
                lines += std::to_string(m.rcMonitor.right - m.rcMonitor.left) + '\t' + std::to_string(m.rcMonitor.bottom - m.rcMonitor.top) + '\t' +
                         (m.dwFlags & MONITORINFOF_PRIMARY ? '1' : '0') + '\n';
        } else if (kind == 1) {
            for (auto& w : open_windows()) {
                for (auto& c : w.title) if (c < 32) c = L' ';
                lines += std::to_string(reinterpret_cast<uintptr_t>(w.window)) + '\t' + narrow(w.title) + '\n';
            }
        } else {
            lines = sound_devices();
        }
        return 0;
    });
    return give(lines, out, room);
}

// `n`: monitor, window, fps, Mb/s, height, cursor, test, codec, preset, full, zero, and left, top, right and
// bottom of the part. `out`: the capture, width, height, codec, whether it is 4:4:4.
extern "C" int32_t bloodtray_record_open(const int64_t* n, uint64_t count, const uint8_t* ffmpeg, uint64_t ffmpeg_len, int64_t* out, uint64_t room) {
    return guarded([&] {
        if (count < 16 || room < 5) return int32_t(E_INVALIDARG);
        Params p;
        p.monitor = unsigned(n[0]);
        p.window = static_cast<unsigned long long>(n[1]);
        p.fps = unsigned(std::clamp<int64_t>(n[2], 1, 240));
        p.mbps = unsigned(std::clamp<int64_t>(n[3], 1, 150));
        p.height = unsigned(std::clamp<int64_t>(n[4], 0, 8192));
        p.cursor = n[5] != 0;
        p.test = int(n[6]);
        p.flash = p.test > 0;
        p.codec = int(n[7]);
        p.preset = int(n[8]);
        p.full = n[9] != 0;
        p.zero = n[10];
        p.crop = {LONG(n[11]), LONG(n[12]), LONG(n[13]), LONG(n[14])};
        p.hdr = n[15] != 0;
        p.ffmpeg = wide(ffmpeg, ffmpeg_len);
        auto c = std::make_unique<Capture>();
        c->desktop = open_desktop(p);
        unsigned w, h;
        int codec;
        bool full;
        desktop_size(c->desktop, w, h, codec, full);
        out[1] = w;
        out[2] = h;
        out[3] = codec;
        out[4] = full;
        out[0] = reinterpret_cast<intptr_t>(c.release());
        return 0;
    });
}

extern "C" int32_t bloodtray_record_frame(uint64_t capture, uint32_t flags, int64_t slot) {
    auto c = reinterpret_cast<Capture*>(capture);
    return guarded([&] { return desktop_frame(c->desktop, flags & 1, flags & 2, slot); });
}

// The next encoded picture: its number, time, whether it is a keyframe, and bytes.
extern "C" uint32_t bloodtray_record_packet(uint64_t capture, int64_t* out, uint64_t room) {
    auto c = reinterpret_cast<Capture*>(capture);
    uint32_t found = 0;
    guarded([&] {
        auto& ready = desktop_packets(c->desktop);
        if (ready.empty() || room < 4) return 0;
        auto p = std::make_shared<const Packet>(std::move(ready.front()));
        ready.pop_front();
        out[0] = int64_t(c->first + c->packets.size());
        out[1] = p->ts;
        out[2] = p->key;
        out[3] = int64_t(p->bytes.size());
        c->packets.push_back(std::move(p));
        found = 1;
        return 0;
    });
    return found;
}

extern "C" void bloodtray_record_forget(uint64_t capture, uint64_t before) {
    auto c = reinterpret_cast<Capture*>(capture);
    while (c->first < before && !c->packets.empty()) {
        c->packets.pop_front();
        c->first++;
    }
}

extern "C" void bloodtray_record_close(uint64_t capture) { delete reinterpret_cast<Capture*>(capture); }

// `n`: zero, where from, the process, the computer's sound and how loud in percent, the microphone and how loud.
extern "C" uint64_t bloodtray_record_sound_open(const int64_t* n, uint64_t count, const uint8_t* output, uint64_t output_len, const uint8_t* input, uint64_t input_len) {
    uint64_t made = 0;
    guarded([&] {
        if (count < 7) return 0;
        SoundParams p;
        p.zero = n[0];
        p.kind = int(n[1]);
        p.process = n[2] ? unsigned(n[2]) : GetCurrentProcessId();
        p.system = n[3] != 0;
        p.system_gain = int(n[4]);
        p.mic = n[5] != 0;
        p.mic_gain = int(n[6]);
        p.output = wide(output, output_len);
        p.input = wide(input, input_len);
        made = reinterpret_cast<uintptr_t>(new Sound(p));
        return 0;
    });
    return made;
}

extern "C" void bloodtray_record_sound_set(uint64_t sound, uint32_t system, uint32_t system_gain, uint32_t mic, uint32_t mic_gain) {
    reinterpret_cast<Sound*>(sound)->set(system != 0, int(system_gain), mic != 0, int(mic_gain));
}

extern "C" void bloodtray_record_sound_keep(uint64_t sound, uint64_t blocks) { reinterpret_cast<Sound*>(sound)->keep(size_t(blocks)); }
extern "C" uint32_t bloodtray_record_sound_news(uint64_t sound) { return reinterpret_cast<Sound*>(sound)->news(); }
extern "C" uint64_t bloodtray_record_sound_bytes(uint64_t sound) { return reinterpret_cast<Sound*>(sound)->bytes(); }
extern "C" void bloodtray_record_sound_close(uint64_t sound) { delete reinterpret_cast<Sound*>(sound); }

// `n`: width, height, fps, Mb/s, kb/s of the sound, HEVC, whether there is sound, whether by ffmpeg in any case.
extern "C" uint64_t bloodtray_record_save_open(const int64_t* n, uint64_t count, const uint8_t* path, uint64_t path_len, const uint8_t* ffmpeg, uint64_t ffmpeg_len) {
    uint64_t made = 0;
    guarded([&] {
        if (count < 8) return 0;
        SaveParams p;
        p.width = unsigned(n[0]);
        p.height = unsigned(n[1]);
        p.fps = unsigned(n[2]);
        p.mbps = unsigned(n[3]);
        p.audio_kbps = unsigned(n[4]);
        p.hevc = n[5] != 0;
        p.sound = n[6] != 0;
        p.force_ffmpeg = n[7] != 0;
        p.path = wide(path, path_len);
        p.ffmpeg = wide(ffmpeg, ffmpeg_len);
        made = reinterpret_cast<uintptr_t>(new std::shared_ptr<Save>(std::make_shared<Save>(std::move(p))));
        return 0;
    });
    return made;
}

static Save& save_at(uint64_t save) { return **reinterpret_cast<std::shared_ptr<Save>*>(save); }

extern "C" void bloodtray_record_save_sound(uint64_t save, uint64_t sound, int64_t from) {
    guarded([&] {
        reinterpret_cast<Sound*>(sound)->listen(*reinterpret_cast<std::shared_ptr<Save>*>(save), from);
        return 0;
    });
}

// Gives it the pictures from number `from` to before `until` that are still there. How many those are.
extern "C" uint64_t bloodtray_record_save_video(uint64_t save, uint64_t capture, uint64_t from, uint64_t until) {
    auto c = reinterpret_cast<Capture*>(capture);
    uint64_t given = 0;
    guarded([&] {
        for (uint64_t i = std::max(from, c->first); i < until && i - c->first < c->packets.size(); i++, given++)
            save_at(save).video(c->packets[size_t(i - c->first)]);
        return 0;
    });
    return given;
}

extern "C" void bloodtray_record_save_pause(uint64_t save, int64_t at) { guarded([&] { save_at(save).pause(at); return 0; }); }
extern "C" void bloodtray_record_save_end(uint64_t save, int64_t at) { guarded([&] { save_at(save).end(at); return 0; }); }

extern "C" int32_t bloodtray_record_save_state(uint64_t save, int64_t* out, uint64_t room) {
    const auto s = save_at(save).state();
    if (room >= 5) {
        out[0] = s.backlog;
        out[1] = s.written;
        out[2] = s.room;
        out[3] = s.frames;
        out[4] = s.length;
    }
    return s.status;
}

extern "C" void bloodtray_record_save_close(uint64_t save) { delete reinterpret_cast<std::shared_ptr<Save>*>(save); }

// Gives a finished file its name. 1 if that worked, 0 if there is a file of this name, else a failure.
extern "C" int32_t bloodtray_record_publish(const uint8_t* from, uint64_t from_len, const uint8_t* to, uint64_t to_len) {
    return guarded([&] {
        // Without MOVEFILE_REPLACE_EXISTING: nothing is ever replaced.
        if (MoveFileExW(wide(from, from_len).c_str(), wide(to, to_len).c_str(), MOVEFILE_WRITE_THROUGH)) return 1;
        const DWORD e = GetLastError();
        return e == ERROR_ALREADY_EXISTS || e == ERROR_FILE_EXISTS ? 0 : int32_t(HRESULT_FROM_WIN32(e));
    });
}

// The window in front, unless it is ours, whether it fills the monitor (or is `window` and fills one), and the
// path of its program.
extern "C" uint64_t bloodtray_record_front(uint64_t window, uint32_t monitor, int64_t* out, uint64_t out_room, uint8_t* path, uint64_t room) {
    std::string program;
    guarded([&] {
        HWND front = GetForegroundWindow();
        if (out_room >= 2) {
            out[0] = reinterpret_cast<intptr_t>(front);
            out[1] = fills_monitor(front, reinterpret_cast<HWND>(window), monitor);
        }
        program = path_of(front);
        return 0;
    });
    return give(program, path, room);
}

// The front window that can be recorded, not counting ours nor what lies on top but lets clicks through.
extern "C" uint64_t bloodtray_record_front_window() {
    uint64_t found = 0;
    guarded([&] {
        for (auto& w : open_windows()) {
            if (IsIconic(w.window) || GetWindowLongW(w.window, GWL_EXSTYLE) & (WS_EX_TRANSPARENT | WS_EX_NOACTIVATE)) continue;
            found = reinterpret_cast<uintptr_t>(w.window);
            break;
        }
        return 0;
    });
    return found;
}

// The paths of the programs that have a visible window, a line for each.
extern "C" uint64_t bloodtray_record_programs(uint8_t* out, uint64_t room) {
    std::string lines;
    guarded([&] {
        for (auto& w : open_windows()) {
            const auto path = path_of(w.window);
            if (!path.empty()) lines += path + '\n';
        }
        return 0;
    });
    return give(lines, out, room);
}

// Whether `window` is there and belongs to the process `owner`, or to any if that is 0. The owner, or 0.
extern "C" uint32_t bloodtray_record_owner(uint64_t window) {
    DWORD pid = 0;
    if (window) GetWindowThreadProcessId(reinterpret_cast<HWND>(window), &pid);
    return pid;
}

// Leaves the windows of this program out of recordings of the monitor, or no more. 1 if Windows did it.
extern "C" uint32_t bloodtray_record_hide_own(uint32_t on) {
    // Only what this hid is shown again: other windows of ours can have reasons of their own.
    static std::mutex mutex;
    static std::vector<HWND> hidden;
    std::lock_guard lock(mutex);
    if (!on) {
        bool ok = true;
        for (HWND w : hidden) if (IsWindow(w)) ok = SetWindowDisplayAffinity(w, WDA_NONE) && ok;
        hidden.clear();
        return ok;
    }
    bool ok = true;
    EnumWindows([](HWND w, LPARAM to) -> BOOL {
        DWORD pid = 0;
        GetWindowThreadProcessId(w, &pid);
        DWORD now = WDA_NONE;
        if (pid != GetCurrentProcessId() || GetWindowLongW(w, GWL_EXSTYLE) & WS_EX_TOOLWINDOW || GetWindow(w, GW_OWNER)) return TRUE;
        // One that is out of sight now can come up while it records.
        if (!GetWindowTextLengthW(w) || (GetWindowDisplayAffinity(w, &now) && now != WDA_NONE)) return TRUE;
        if (SetWindowDisplayAffinity(w, WDA_EXCLUDEFROMCAPTURE)) hidden.push_back(w);
        else *reinterpret_cast<bool*>(to) = false;
        return TRUE;
    }, reinterpret_cast<LPARAM>(&ok));
    // The picture without it has to be there before the first one is taken.
    if (ok) DwmFlush();
    return ok;
}

// The local time, for file names.
extern "C" uint64_t bloodtray_record_stamp(uint8_t* out, uint64_t room) {
    SYSTEMTIME t;
    GetLocalTime(&t);
    char text[32];
    snprintf(text, sizeof(text), "%04d-%02d-%02d %02d-%02d-%02d", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
    return give(text, out, room);
}

// The paths of the programs that the Game Bar of Windows knows as games, a line for each. Only read.
extern "C" uint64_t bloodtray_record_games(uint8_t* out, uint64_t room) {
    std::string lines;
    guarded([&] {
        HKEY list = nullptr;
        if (RegOpenKeyExW(HKEY_CURRENT_USER, L"System\\GameConfigStore\\Children", 0, KEY_READ, &list)) return 0;
        wchar_t name[256], path[1024];
        for (DWORD i = 0; i < 2000; i++) {
            DWORD size = 256;
            if (RegEnumKeyExW(list, i, name, &size, nullptr, nullptr, nullptr, nullptr)) break;
            size = sizeof(path);
            if (!RegGetValueW(list, name, L"MatchedExeFullPath", RRF_RT_REG_SZ, nullptr, path, &size)) lines += narrow(path) + '\n';
        }
        RegCloseKey(list);
        return 0;
    });
    return give(lines, out, room);
}
