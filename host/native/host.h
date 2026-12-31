// What the parts of the shim share. None of this is what Blood calls.
#pragma once

#include <windows.h>

#include <string>
#include <stdint.h>

namespace bloodtray_host {

std::wstring to_utf16(const uint8_t* text, size_t len);
std::string to_utf8(const std::wstring& text);

// Queues the answer of a dialog, which the queue keeps however many events follow.
void push_answer(const char* kind, const std::string& text);

// Waits up to `ms` for `handle`, meanwhile letting other threads' SendMessage calls to this one
// through. False if the time ran out.
bool wait_serving_sent(HANDLE handle, DWORD ms);

// The window taken by adopt(), or nullptr.
HWND main_window();

// Puts the main window where bloodtray_host_prepare wants it.
void settle(HWND window);

// Asks an open dialog to close. cancel_dialog returns at once; close_dialog also waits until the
// dialog has sent its answer.
void cancel_dialog();
void close_dialog();

}  // namespace bloodtray_host
