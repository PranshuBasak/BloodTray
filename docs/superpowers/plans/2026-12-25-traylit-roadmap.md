# Traylit roadmap

Traylit is QUANT rewritten in Blood.

QUANT 1.24.1 is about 40,000 lines of Windows Rust and C++ covering several independent subsystems, so the rewrite is split into seven plans. Each one ends with an app that runs and has more tools than the last. [Plan 1](2026-12-25-traylit-1-foundation.md) is done and [plan 2](2026-12-26-traylit-2-images-documents.md) is written. Each later plan is written when the one before it lands, because it depends on interfaces that will exist by then.

**Reference source (the spec):** `https://github.com/PranshuBasak/QUANT` at commit `4d9a823c13bc51b5db1326f2fc35e24f56b58af8`. Where a plan is silent, the reference behaviour wins.

## What was tested on this PC (25 December 2026)

Blood 0.0.23, LLVM 23.1.7, Windows 11, Intel Iris Xe.

| Question | Result |
|---|---|
| Does Blood check, test and build natively on Windows? | Yes |
| Does its UI open real windows? | Yes: a main window plus an overlay hidden from screen capture |
| Can a C++ shim provide the tray icon, global hotkey and file drop? | Yes, all three reached the Blood UI |
| Right-click | Blood 0.0.23 does not deliver it on Windows. The shim catches it instead |
| Background job with cancel | ffmpeg was stopped in under 0.1 s, with no process left behind |
| QUANT's four C++ files (capture, encoder, surface, limiter) | Compile unmodified with clang. Not yet linked or run from Blood |
| Windows OCR (WinRT) from the shim | Answers, 2 languages found. Recognition itself not tried |
| Headless UI tests | Pass |
| Tool catalogue | Blood reads `ui/en.json` as 103 active tools |
| Windows SDK 10.0.19041 already on this PC | Too old for Blood's UI. Plan 1 uses Microsoft's 10.0.26100 NuGet packages, no admin rights needed |

**Not tested yet:** ONNX Runtime, video playback inside a Blood window, screen recording driven from Blood, and the glass effect. The plans that need them start with a small spike.

## Decisions

1. **Windows only.** The 17,000-line Linux version is a separate back-end and is left out.
2. **Blood for the app, C++ for Windows internals.** All app logic and UI is Blood. The existing C++ (screen capture, NVENC, bandwidth limiter) is reused, not translated. Rust code that called Windows COM/WinRT becomes a thin C++ shim.
3. **Node scripts stay.** Phone pairing, file links and translation keep using the bundled `ui/*.cjs` under Node. Blood's own TLS and crypto are unaudited, and its authors say not to use them in production.
4. **No auto-update until this version has its own releases.** The original updater installs `noqter/QUANT` releases, which would replace Traylit with the original Rust app.
5. **Separate data folder:** `%APPDATA%\Traylit`. On first run it copies settings from `%APPDATA%\QUANT` and never writes there, so both apps can be installed.
6. **The disabled suite is not ported** (island, portal, deck, pulse, pocket: 5 catalogue entries, off in the original).
7. **Name:** the app is Traylit everywhere, with its own icon in plan 7. Until then it uses the original icon. Files named by QUANT are still recognised.
8. **MIT notice kept:** `LICENSE` keeps "Copyright (c) 2026 noqter and QUANT contributors".

## Plans

| # | Plan | Tools added | Total |
|---|---|---|---|
| 1 | Foundation: toolchain, app shell, settings, tray, job engine | 13 text tools, stopwatch, countdown, contrast, shades, gradient, symbols, 20 ffmpeg tools | 39 |
| 2 | Images and documents, library page | crop, effects, blur, jpeg, pixel, sharpen, avatar, border, rotate, convert, resize, qr, finder, palette, imageinfo, cutout, voicesplit, mega, paper, fit, reframe | 60 |
| 3 | Online media and recovery | 16 downloaders, netcheck, duplicate, restore | 79 |
| 4 | System tools | disk, uninstall, sorter, display, limiter, clicker, antiscreenshare | 86 |
| 5 | Capture and audio, video player with trimming in the library | capture, clipping, screenshot, mixer, microphone, voice, narration | 93 |
| 6 | Vision and phone | ocr, translate, phone, filelink, wifimic, wificam, touchpad, clipboard, second, speaker | 103 |
| 7 | Release: tabs, glass look, tour, MCP, start with Windows, saved window position, icon, installer, CI, keyboard reach for controls scrolled out of view, parity audit | none | 103 |

Tools that are not ported yet stay in the list with a "Coming in a later version" page, so the gap is always visible.

## Main risks

- **Blood is pre-alpha** and has published a release almost daily, with breaking changes. Every plan pins 0.0.23. Upgrading is its own task, never a side effect.
- **Plan 5 is the hardest.** It reworks about 10,000 lines around real-time capture and audio, and several of its tests need real hardware.
- **Plan 4 deletes, moves and uninstalls things.** Its reference safety checks are ported together with their tests before any button is connected.
- **Blood's UI lacks some things QUANT uses**, such as blurred glass and video playback. Those need shim windows and may not look identical.
