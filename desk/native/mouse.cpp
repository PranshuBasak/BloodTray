// The mouse and the keys of the auto clicker.
#include "desk.h"

namespace {

bool pointer(POINT* at) {
    return GetCursorPos(at) != FALSE;
}

INPUT button_input(DWORD flags) {
    INPUT input{};
    input.type = INPUT_MOUSE;
    input.mi.dwFlags = flags;
    return input;
}

}  // namespace

// Whether the key is down, or has been since the last call.
extern "C" uint32_t bloodtray_desk_key_held(uint32_t vk) {
    SHORT state = GetAsyncKeyState(static_cast<int>(vk));
    return (state & 0x8000) != 0 || (state & 1) != 0 ? 1 : 0;
}

extern "C" uint32_t bloodtray_desk_pointer(int32_t* at, size_t len) {
    POINT p;
    if (len < 2 || !pointer(&p)) return 0;
    at[0] = p.x;
    at[1] = p.y;
    return 1;
}

// Clicks the left, the middle or the right button. `how` has 1 to click at `x`, `y` rather than where the
// pointer is, and 2, which only the trial sets, to click windows of this program too. 0 if it is done, 1 if
// the place is on no screen, 2 if it is in a window of this program, 3 if the pointer cannot be read or
// moved, 4 if Windows blocks the click.
extern "C" uint32_t bloodtray_desk_click(int32_t x, int32_t y, uint32_t how, uint32_t button) {
    POINT at{x, y};
    if (!(how & 1) && !pointer(&at)) return 3;
    if (!MonitorFromPoint(at, MONITOR_DEFAULTTONULL)) return 1;
    DWORD process = 0;
    GetWindowThreadProcessId(GetAncestor(WindowFromPoint(at), GA_ROOT), &process);
    if (process == GetCurrentProcessId() && !(how & 2)) return 2;
    if ((how & 1) && !SetCursorPos(at.x, at.y)) return 3;
    POINT now;
    if (!pointer(&now)) return 3;
    if (now.x != at.x || now.y != at.y) return 1;
    DWORD down = button == 2 ? MOUSEEVENTF_RIGHTDOWN : button == 1 ? MOUSEEVENTF_MIDDLEDOWN : MOUSEEVENTF_LEFTDOWN;
    DWORD up = button == 2 ? MOUSEEVENTF_RIGHTUP : button == 1 ? MOUSEEVENTF_MIDDLEUP : MOUSEEVENTF_LEFTUP;
    INPUT pair[2] = {button_input(down), button_input(up)};
    UINT sent = SendInput(2, pair, sizeof(INPUT));
    // A button must not stay down.
    if (sent == 1) SendInput(1, &pair[1], sizeof(INPUT));
    return sent == 2 ? 0 : 4;
}
