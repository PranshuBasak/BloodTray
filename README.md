# BloodTray

[![Verified on Blood 0.0.25](https://awesome-blood.pages.dev/badges/PranshuBasak/Traylit.svg)](https://awesome-blood.pages.dev/projects/PranshuBasak/Traylit)
[![Listed on BloodBank](https://bank.bloodpkgs.org/badge.svg)](https://bank.bloodpkgs.org/?q=traylit)

[![BloodTray on Product Hunt](https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1384097&theme=light)](https://www.producthunt.com/products/traylit)
[![BloodTray on BloodBank](https://bank.bloodpkgs.org/badge/apps/traylit.svg)](https://bank.bloodpkgs.org/)

A Windows tray app with 103 small tools. Until version 1.0 it was called Traylit.
[bloodtray.pranshubasak.site](https://bloodtray.pranshubasak.site) · [60-second film](https://youtu.be/aYIHM-yHzCw)

**Inspired by and rewritten from [QUANT](https://github.com/noqter/QUANT) by
[noqter](https://github.com/noqter) and its contributors.** The idea, the tools and the look are theirs.

## Why it exists

[Blood](https://github.com/anomalyco/blood) is a brand-new language, and it was making waves. I wanted
to know how it holds up in a real app, so I rebuilt one I like in it and measured the result:

| | BloodTray 1.0.0 |
|---|---|
| From the click to the window | 0.3 s |
| Processor while it waits | under 0.7 % of one core |
| Memory | 148 MB |
| The program | 8.2 MB |

Measured on one Windows 11 PC in December 2026.

Blood is pre-alpha and changes often, so the version is pinned in `workspace.blood`.

## Working tools

| Group | Tools |
|---|---|
| Text | Word count, Letter case, Clean lines, JSON formatter, Base64, URL encoding |
| Utilities | Password maker, UUID generator, Color picker, Unix time, Data size, Percentages, Symbol library |
| Time | Random picker, Stopwatch, Countdown |
| Color | Color contrast, Color shades, Gradient maker, Color Finder, Photo palette, Image info |
| Capture | Screen recording, Clipping, Screenshot, Live OCR, Live Translator |
| Images | Crop, effects, blur, JPEG size, pixelate, sharpen, avatar, border, rotate, convert and resize an image, Remove background, QR code |
| Video | Video speed, Frame rate, Video size, Rotate video, Video crop, Loop video, Convert to MP4, Video frame, Video to GIF, Mute video, Compress video, Fit, Reframe |
| Audio | Normalize audio, Reduce noise, Mono audio, Audio speed, Bass boost, Fade in, Shorten pauses, Audio volume, Extract audio, Voice Split |
| Sound | App mixer, Microphone, Voice Changer, Record Voice |
| Online | Videos and sound from YouTube, TikTok, Twitch, Kick, Instagram, Streamable, Dailymotion and X, Internet speed, Bandwidth limiter |
| Phone | Files and text, File link, and the phone as microphone, camera, touchpad, speaker, second screen and shared clipboard |
| Windows | Display colour, Auto clicker, Anti screen share, Disk map, Uninstaller, Duplicates, Restore files, Auto Sorter |
| Files | Mega Converter (34 formats), Documents & PDF |

The video and audio tools need [ffmpeg](https://ffmpeg.org): a `tools\` folder beside
`BloodTray.exe` holding `ffmpeg.exe` and `ffprobe.exe` is used if there is one, else they are looked
for on `PATH`.

The **Library** page has the results: small pictures, search, order, rename, copy, export and the
Recycle Bin. Pictures open in the app, everything else in your usual program.

What else some tools need:

- Remove background and Voice Split use the ONNX Runtime of Windows (`System32\onnxruntime.dll`); a
  newer `onnxruntime.dll` in `tools\` goes before it.
- Voice Split downloads the Spleeter models (49 MB) from GitHub the first time, checks them, and
  keeps them in `%APPDATA%\BloodTray\Models`.
- The downloads fetch [yt-dlp](https://github.com/yt-dlp/yt-dlp), and for YouTube [Node.js](https://nodejs.org). The
  limiter fetches the signed driver [WinDivert](https://github.com/basil00/WinDivert) and asks for an administrator's
  consent at every start; an antivirus or Memory integrity may block it. Each is fetched once, after a click, in a fixed
  version whose SHA-256 is checked. Download only what you have the right to.
- As a microphone for other programs the phone, and the voice changer, need a virtual cable such as
  [VB-CABLE](https://vb-audio.com/Cable/); as a camera the phone needs [OBS Studio](https://obsproject.com). The voice
  models are those of [w-okada](https://github.com/w-okada/voice-changer), if you run it.
- The phone needs only its browser and the same Wi-Fi. Nobody vouches for the certificate of a computer at
  home, so the browser warns once; BloodTray shows its fingerprint to compare. The encryption comes from
  Blood's own `tls` package, which is young and was not audited: use the phone tools at home, not on a
  network of strangers. Phone files goes without encryption, under a secret address that ends by itself.
- Word, Excel and PowerPoint files become PDF through [LibreOffice](https://www.libreoffice.org), and
  PDFs get smaller through [Ghostscript](https://ghostscript.com), if you have them installed.
- Text in PDFs is read with the languages that Windows has for it (Settings > Time & language).

What goes online, and when, is on the [privacy page](https://bloodtray.pranshubasak.site/privacy). In short: only the tools
that need it, only when they are used, and nothing is reported to anyone.

## Updates

Under Settings, BloodTray looks for a newer release in a GitHub repository, only when you ask or if you switch the
daily check on. It is the one that the release was built in, and you can enter any other as `owner/name`. The setup it
downloads is checked against the SHA-256 that GitHub gives for it before it runs. An update from another repository
runs that author's program, so enter only one you trust.

## Set up

Windows 10 or 11 (x64). From the project folder:

```bat
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
```

It checks for Blood, LLVM, the MSVC build tools and git, and prints the install command for anything
missing. Then it downloads the Windows SDK and the U-2-Net model for Remove background into
`.toolchain`, and the QUANT source, which serves as the specification, into `.reference`. The script itself needs no administrator rights; installing
LLVM and the Build Tools does. It is safe to run again. `-ExecutionPolicy Bypass` is there because a
Windows PC does not run scripts by default.

## Build and run

```bat
tools\build.cmd
out\BloodTray.exe
```

This makes a release build, `out\BloodTray.exe`, with its `assets\` and `models\` folders beside it.
They belong together.

Closing the window hides it to the tray. The tray icon, a second start and Ctrl+Alt+F11 bring it
back; Quit is in the tray menu. A countdown that ends while the window is hidden or minimized is
told by a Windows notification without a sound; a click on it shows the window.

"Start with Windows" is in the settings, and ticked in the setup: BloodTray then waits hidden beside the clock.

Settings are kept in `%APPDATA%\BloodTray`. On the first start everything in `%APPDATA%\Traylit`, from before
version 1.0, moves there. Without that they are taken over from QUANT's `%APPDATA%\QUANT`, which is only read. With no saved language, BloodTray is in Czech on a Windows
shown in Czech or Slovak, and in English on any other. Results go to `Downloads\BloodTray` unless the
settings name another folder, and never replace a file. Who has a `Downloads\Traylit` goes on there. A folder chosen in QUANT is kept; QUANT's
usual `Downloads\QUANT` is not.

## Known limits

- The tools for the screen, the sound, the phone and the network were tried by tests on a Windows server, which has no
  graphics card, microphone or phone. They have not run on many real PCs yet.
- The version of yt-dlp is fixed. When a platform changes, a download can fail until a new version of BloodTray.
- A crash during a job ends the app at once, and can leave a `.bloodtray-<number>` folder with an
  unfinished file in the output folder. A start removes such folders once they are a day old.
- Pictures can have up to 67 megapixels, the limit of Blood's `image` package.
- Controls scrolled out of view cannot be reached with the Tab key (Blood 0.0.28).
- ffmpeg installed while BloodTray runs, with `winget install Gyan.FFmpeg`, is found only after
  BloodTray is quit from the tray and started again.

## Test

```bat
tools\b.cmd blood test core
tools\b.cmd blood test pictures
tools\b.cmd blood test vision
tools\b.cmd blood test engine
tools\b.cmd blood test host
tools\b.cmd blood test app
tools\b.cmd blood test win
tools\b.cmd blood test kit --timeout=300
```

`tools\b.cmd` runs a command with the compiler and SDK paths set, so run every `blood` command
through it. The `engine`, `app` and `kit` tests run the ffmpeg on
`PATH`. The `kit` tests move the mouse and record the screen. With `BLOODTRAY_ONLINE=1` some tests use the internet, a
virtual sound cable and, as an administrator, the driver of the speed limiter.

`.github/workflows/windows.yml` runs all of this on every push. A tag such as `v1.1.0-preview` also builds the zip and
the setup, tries the setup out, and publishes both as a release of the repository that the tag is in, with the notes
from `docs/releases`.

## License

MIT, see `LICENSE`. `vision/native/onnxruntime_c_api.h` is from Microsoft's ONNX Runtime, also MIT,
see `vision/native/LICENSE-onnxruntime`.

## Website and release

The website is in [`site/`](site), a Next.js page that takes its tool list and pictures from the app:
`npm run sync-app`, `npm run dev`, `npm run check`, `npm run e2e`.

Supabase keeps the visits and the app's zip. [`site/supabase/migrations`](site/supabase/migrations) makes
the tables, the reports and the public bucket `releases`: `npx supabase login`, `npx supabase link`, then
`npx supabase db push`. The build needs `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (never a secret key). Without the two, nothing is counted, and the
privacy page says so. The browser sends its hits straight to Supabase, so the site stays plain files. Before
"Accept all" a hit holds only what happened and on which page. `metrics_daily` and the other `metrics_` views
are the reports.

A new version of the app goes out with `npm run publish:app -- <version> "What is new"`, once
`tools\package.ps1`, `tools\installer.ps1` and `tools\installer_test.ps1` have made and tested it.

The launch film is a web page too, in [`video/`](video): `bash video/make.sh` renders it into `out/video`, with pictures
that a build of the app takes of itself and music made by `music.py`. `node video/thumbnail.mjs` makes its thumbnail. Its fonts, Schibsted Grotesk and Martian Mono, are under the SIL Open Font License 1.1.
`tools\installer.ps1 <version>` makes the setup from the same files, with NSIS. `tools\package.ps1 <version>` makes the zip of a release. It puts Microsoft's own `onnxruntime.dll` in it,
as the one in an older Windows is too old for Remove background and Voice Split. Put that file with its
`LICENSE` and `ThirdPartyNotices.txt` into `.toolchain\onnxruntime` first; they are in the `onnxruntime`
package of Python, 1.23.2.
