# Traylit

A Windows tray app with many small tools. Traylit is a rewrite of `noqter/QUANT` in
[Blood](https://github.com/anomalyco/blood). It opens like the original and lists all 103 of its
tools; 39 of them work so far.

Blood is pre-alpha and changes often, so the version is pinned in `workspace.blood`.

## Working tools

| Group | Tools |
|---|---|
| Text | Word count, Letter case, Clean lines, JSON formatter, Base64, URL encoding |
| Utilities | Password maker, UUID generator, Color picker, Unix time, Data size, Percentages, Symbol library |
| Time | Random picker, Stopwatch, Countdown |
| Color | Color contrast, Color shades, Gradient maker |
| Video | Video speed, Frame rate, Video size, Rotate video, Video crop, Loop video, Convert to MP4, Video frame, Video to GIF, Mute video, Compress video |
| Audio | Normalize audio, Reduce noise, Mono audio, Audio speed, Bass boost, Fade in, Shorten pauses, Audio volume, Extract audio |

The video and audio tools need [ffmpeg](https://ffmpeg.org): a `tools\` folder beside
`Traylit.exe` holding `ffmpeg.exe` is used if there is one, else ffmpeg is looked for on `PATH`.

## Set up

Windows 10 or 11 (x64). From the project folder:

```bat
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
```

It checks for Blood, LLVM, the MSVC build tools and git, and prints the install command for anything
missing. Then it downloads the Windows SDK into `.toolchain` and the QUANT source, which serves as
the specification, into `.reference`. The script itself needs no administrator rights; installing
LLVM and the Build Tools does. It is safe to run again. `-ExecutionPolicy Bypass` is there because a
Windows PC does not run scripts by default.

## Build and run

```bat
tools\build.cmd
out\Traylit.exe
```

This makes a release build, `out\Traylit.exe`, with its `assets\` folder beside it. The two
belong together.

Closing the window hides it to the tray. The tray icon, a second start and Ctrl+Alt+F11 bring it
back; Quit is in the tray menu. A countdown that ends while the window is hidden or minimized is
told by a Windows notification without a sound; a click on it shows the window.

Settings are kept in `%APPDATA%\Traylit`. On the first start they are taken over from QUANT's
`%APPDATA%\QUANT`, which is only read. With no saved language, Traylit is in Czech on a Windows
shown in Czech or Slovak, and in English on any other. Results go to `Downloads\Traylit` unless the
settings name another folder, and never replace a file. A folder chosen in QUANT is kept; QUANT's
usual `Downloads\QUANT` is not.

## Known limits

- A crash during a job ends the app at once, and can leave a `.traylit-<number>` folder with an
  unfinished file in the output folder. A start removes such folders once they are a day old.
- Controls scrolled out of view cannot be reached with the Tab key (Blood 0.0.23).
- ffmpeg installed while Traylit runs, with `winget install Gyan.FFmpeg`, is found only after
  Traylit is quit from the tray and started again.

## Test

```bat
tools\b.cmd blood test core
tools\b.cmd blood test engine
tools\b.cmd blood test host
tools\b.cmd blood test app
```

`tools\b.cmd` runs a command with the compiler and SDK paths set, so run every `blood` command
through it. The `engine` and `app` tests run the ffmpeg on `PATH`.

## License

MIT, see `LICENSE`.
