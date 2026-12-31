# Building BloodTray

## What you need

Windows 10 or 11 on x64, and about 5 GB of space.

| Tool | Version | How to get it |
|---|---|---|
| Blood | exactly 0.0.28 | `tools\setup.ps1` prints the commands |
| LLVM with Clang | 19 or newer | `winget install LLVM.LLVM` |
| MSVC build tools | 2019 or newer | `winget install Microsoft.VisualStudio.2022.BuildTools` with the C++ workload |
| git | any | `winget install Git.Git` |
| ffmpeg | any recent one | `winget install Gyan.FFmpeg`, for the tests and the video tools |

Blood is pre-alpha and changes often. So its version is fixed in [workspace.blood](../workspace.blood), and those of its
libraries in [package.lock](../package.lock).

## Set up once

```powershell
git clone https://github.com/PranshuBasak/BloodTray
cd BloodTray
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
```

The script looks for the tools above and says how to get what is missing. Then it fetches the Windows SDK and the model for
Remove background into `.toolchain`, and QUANT's source, which is the specification, into `.reference`. It needs no
administrator rights, compares each download with a SHA-256, and can be run again at any time.

`-ExecutionPolicy Bypass` is there because Windows doesn't run scripts by default. It holds for this one call.

## Build and run

```powershell
tools\build.cmd
out\BloodTray.exe
```

This makes a release build with `assets` and `models` beside it. They belong together. The first build takes some minutes,
later ones about one.

## Test

Every `blood` command goes through `tools\b.cmd`, which sets the paths of the compiler and the SDK.

```powershell
tools\b.cmd blood test core
tools\b.cmd blood test app -k "library"
```

| Package | Tests | Needs |
|---|---|---|
| core | 91 | |
| pictures | 38 | ffmpeg |
| vision | a few, with real PDFs | |
| engine | 118 | ffmpeg |
| host | 23 | |
| online | 24 | |
| files | 52 | ffmpeg |
| desk | 52 | |
| record | 37 | ffmpeg |
| sound | 35 | |
| link | 28 | Node.js 25 or newer |
| app | 424 | ffmpeg |

The tests make files only in temporary folders of their own. They change no settings of Windows, record no screen and no
microphone, and use no server on the internet.

Before a change is finished: `blood check` and `blood lint` for the packages it touches, and the tests of `app`.

## Look at a page without opening the app

```powershell
out\BloodTray.exe --headless-render page.png --frames 2 --open blur
```

`--open` takes the id of a tool. For the pages of `desk`, `record`, `sound` and `link` there are also `--view <n>`,
`--compact` and `--czech`.

## The setup

```powershell
tools\package.ps1 1.1.0
tools\installer.ps1 1.1.0
tools\installer_test.ps1 1.1.0
```

`package.ps1` makes the zip. It puts Microsoft's `onnxruntime.dll` in it, as the one of an older Windows is too old for
Remove background and Voice Split. Put that file with its `LICENSE` and `ThirdPartyNotices.txt` into
`.toolchain\onnxruntime` first. They are in the `onnxruntime` package of Python, 1.23.2.

`installer.ps1` makes the setup with NSIS, and `installer_test.ps1` installs it, looks at the files, and removes it again.

## The website

[`site/`](../site) is a Next.js page.

```powershell
cd site
npm install
npm run dev
npm run check      # types, lint and tests
npm run e2e        # in a real browser
```

| Command | What it takes over |
|---|---|
| `npm run sync-app` | The list of tools and their pictures, from a build of the app |
| `npm run sync-bench` | The measurements of [bench](../bench) |
| `npm run learn-blood` | Nothing: it runs the course's Blood examples through the compiler |

The course is in `content/learn`, a file for each module.

Supabase keeps the visits and the files of the releases. [`supabase/migrations`](../site/supabase/migrations) makes the
tables, the reports and the public bucket `releases`: `npx supabase login`, `npx supabase link`, then `npx supabase db push`.
The build needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (never a secret key). Without the two
nothing is counted, and the privacy page says so. Before "Accept all" a hit holds only what happened and on which page.

A new version goes out with `npm run publish:app -- <version> "What is new"`, once the setup has been made and tested.

## The film

The launch film is a web page too, in [`video/`](../video). `bash video/make.sh` renders it into `out/video`, with pictures
that a build of the app takes of itself and music made by `music.py`. `node video/thumbnail.mjs` makes its thumbnail.
