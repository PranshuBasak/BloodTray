// What the parts of the recorder share: the picture's way from a source through an encoder into packets.
//
// The sources and encoders in desktop.cpp and encoders.cpp are taken from QUANT (src/native/desktop.cpp),
// Copyright (c) 2026 noqter and QUANT contributors, MIT licence, see the LICENSE file of this repository.
#pragma once
#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <wrl/client.h>
#include <d3d11_4.h>
#include <dxgi1_6.h>
#include <cstdint>
#include <deque>
#include <memory>
#include <string>
#include <vector>

namespace bloodtray_record {

using Microsoft::WRL::ComPtr;

inline void check(HRESULT hr) { if (FAILED(hr)) throw static_cast<int>(hr); }

// Failures that are none of Windows'.
enum Failure {
    BAD_SOURCE = -2, BAD_SIZE = -3, BAD_FORMAT = -6, NO_TONE = -7, WINDOW_GONE = -8,
    NO_ENCODER = -20, NO_FFMPEG = -21, PIPE_BROKEN = -22, WINDOW_HIDDEN = -24, NO_FRAMES = -23,
    DESKTOP_DENIED = -10001,
};

enum Codec { AUTO = 0, NV_H264 = 1, NV_HEVC = 2, MF_HARDWARE = 3, MF_SOFTWARE = 4, FFMPEG = 5 };

// `monitor` counts like EnumDisplayMonitors, the same list the app shows. A `crop` with a width is
// the part of the source that is taken.
struct Params {
    unsigned monitor = 0;
    unsigned long long window = 0;
    unsigned fps = 60, mbps = 16, height = 0;
    bool cursor = false;
    int test = 0;
    int codec = AUTO;
    int preset = 1;
    bool full = false, hdr = false, flash = false;
    // The start of the clock that all times count from, of QueryPerformanceCounter in 100 ns.
    long long zero = 0;
    RECT crop{};
    std::wstring ffmpeg;
};

struct Packet {
    std::vector<unsigned char> bytes;
    long long ts = 0;  // In 100 ns since `zero`.
    bool key = false;
};

struct Encoder {
    virtual ~Encoder() {}
    virtual void encode(ID3D11Texture2D* frame, long long ts, bool key, std::deque<Packet>& out) = 0;
    // Takes what has become ready since, without a new picture.
    virtual void poll(std::deque<Packet>&) {}
};

// NVENC. Throws where there is none.
std::unique_ptr<Encoder> make_nvenc(ID3D11Device* device, unsigned w, unsigned h, unsigned fps, unsigned mbps, bool hevc, int speed, bool full);
// The H.264 encoder of the graphics card that Media Foundation offers, or that of Windows itself.
std::unique_ptr<Encoder> make_mf(ID3D11Device* device, LUID luid, bool hardware, unsigned w, unsigned h, unsigned fps, unsigned mbps, int speed);
// A child process of ffmpeg.
std::unique_ptr<Encoder> make_ffmpeg(ID3D11Device* device, const std::wstring& program, unsigned w, unsigned h, unsigned fps, unsigned mbps, int speed);

// An NV12 texture as bytes, without the padding of the graphics card's lines.
struct Readback {
    ComPtr<ID3D11Texture2D> staging;
    void read(ID3D11Texture2D* frame, unsigned width, unsigned height, uint8_t* to);
};

struct Desktop;
Desktop* open_desktop(const Params& p);
void close_desktop(Desktop* d) noexcept;
void desktop_size(Desktop* d, unsigned& w, unsigned& h, int& codec, bool& full);
// 1 when a picture went to the encoder, 0 when the source has not changed, 2 when the monitor had to be
// opened again. `slot` is the time this turn of the loop stands for.
int desktop_frame(Desktop* d, bool key, bool repeat, long long slot);
std::deque<Packet>& desktop_packets(Desktop* d);
void desktop_poll(Desktop* d);

// Media Foundation is not part of the "N" editions of Windows. Nothing of it may be called without this.
bool has_media_foundation();

// The clock of Windows in 100 ns.
long long ticks();

std::wstring wide(const uint8_t* text, uint64_t len);
std::string narrow(const std::wstring& text);

}  // namespace bloodtray_record
