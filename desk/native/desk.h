// What the parts of this shim share. None of this is what Blood calls.
#pragma once

#include <windows.h>

#include <stdint.h>
#include <string.h>
#include <functional>
#include <string>

namespace bloodtray_desk {

std::wstring wide(const uint8_t* text, size_t len);
std::string narrow(const std::wstring& text);

// Copies `answer` to `out` if it fits, and says how long it is.
size_t give(const std::string& answer, uint8_t* out, size_t room);

// One thread owns every small window that lies over the others, and the hotkeys. It starts with the first
// call. False if it could not, or if `work` threw or took longer than some seconds.
bool on_stage(std::function<void()> work, bool wait);

// How many dots of the monitor that `monitor` is a point has, in 96ths.
UINT dots_of(HMONITOR monitor);

// The font of what lies over the screen, `size` dots high. The caller deletes it.
HFONT screen_font(int size);

}  // namespace bloodtray_desk
