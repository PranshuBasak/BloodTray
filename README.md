<p align="center"><img src="docs/images/mark.svg" width="72" alt=""></p>
<h1 align="center">BloodTray</h1>
<p align="center">Record your screen, change pictures and videos, and connect your phone.<br><b>103 small tools in one Windows tray app, written in Blood.</b></p>

<p align="center">
  <a href="https://github.com/PranshuBasak/BloodTray/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/PranshuBasak/BloodTray?style=flat-square&amp;label=Release&amp;labelColor=19191d&amp;color=d20a1e"></a>
  <img alt="Windows 10 and 11, x64" src="https://img.shields.io/badge/Windows_10_%2F_11-x64-79b8ff?style=flat-square&amp;labelColor=19191d">
  <a href="https://github.com/anomalyco/blood"><img alt="Written in Blood 0.0.29" src="https://img.shields.io/badge/Blood-0.0.29-d20a1e?style=flat-square&amp;labelColor=19191d"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-60e5a0?style=flat-square&amp;labelColor=19191d"></a>
</p>

<p align="center">
  <a href="https://bloodtray.pranshubasak.site/#download"><img alt="Download BloodTray for Windows" src="https://img.shields.io/badge/Download_BloodTray-d20a1e?style=for-the-badge"></a><br>
  <a href="https://github.com/PranshuBasak/BloodTray/releases/latest">Release notes</a> · <a href="docs/README.md">Documentation</a> · <a href="docs/build.md">Build from source</a> · <a href="https://youtu.be/aYIHM-yHzCw">60-second film</a>
</p>

> **Inspired by and rewritten from [QUANT](https://github.com/noqter/QUANT) by [noqter](https://github.com/noqter) and its contributors.**
> The idea, the tools and the look are theirs. Until version 1.0 BloodTray was called Traylit.

<p align="center"><a href="site/public/shots/home.webp"><img src="site/public/shots/home.webp" alt="BloodTray's window: a list of tools in two columns" width="82%"></a></p>

All 103 tools are in one window. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> to find one, and <kbd>Ctrl</kbd> + <kbd>M</kbd> for a
narrow window that fits beside a game. Close the window, and BloodTray waits beside the clock.

## Look inside

Click a picture to see it larger. They show example data.

<table>
  <tr>
    <td width="50%" valign="top"><a href="site/public/shots/clipping.webp"><img width="100%" src="site/public/shots/clipping.webp" alt="The Clipping page"></a><br><b>Clipping</b><br>Something great just happened? Save the last seconds with a shortcut.</td>
    <td width="50%" valign="top"><a href="site/public/shots/display.webp"><img width="100%" src="site/public/shots/display.webp" alt="The Display colour page"></a><br><b>Display colour</b><br>See into dark corners. If the app ends, the colours go back by themselves.</td>
  </tr>
  <tr>
    <td valign="top"><a href="site/public/shots/cutout.webp"><img width="100%" src="site/public/shots/cutout.webp" alt="The Remove background page"></a><br><b>Remove background</b><br>Cut out what a photo is of. It happens on your PC, not on a server.</td>
    <td valign="top"><a href="site/public/shots/disk.webp"><img width="100%" src="site/public/shots/disk.webp" alt="The Disk map page"></a><br><b>Disk map</b><br>See what fills your drive. The larger the area, the larger the folder.</td>
  </tr>
  <tr>
    <td valign="top"><a href="site/public/shots/mixer.webp"><img width="100%" src="site/public/shots/mixer.webp" alt="The App mixer page"></a><br><b>App mixer</b><br>Music quieter, voices louder, each program by itself, up to 200 %.</td>
    <td valign="top"><a href="site/public/shots/compress.webp"><img width="100%" src="site/public/shots/compress.webp" alt="The Compress video page"></a><br><b>Compress video</b><br>Make a video fit where only small files are allowed.</td>
  </tr>
</table>

<!-- tools: written by docs/make-tools.mjs -->

<details>
<summary><b>All 103 tools, with pictures</b></summary>

Click a name to see its page. [All 103 tools](docs/tools.md) says what each does and how it works.

| Group | Tools |
|---|---|
| **Images** (19) | [Color Finder](site/public/shots/finder.webp) · [Photo palette](site/public/shots/palette.webp) · [Image info](site/public/shots/imageinfo.webp) · [Color contrast](site/public/shots/contrast.webp) · [Color shades](site/public/shots/shades.webp) · [Gradient maker](site/public/shots/gradient.webp) · [Rotate image](site/public/shots/rotate.webp) · [Remove background](site/public/shots/cutout.webp) · [Convert image](site/public/shots/convert.webp) · [Resize image](site/public/shots/resize.webp) · [Crop image](site/public/shots/crop.webp) · [Photo filters](site/public/shots/effects.webp) · [Blur image](site/public/shots/blur.webp) · [JPEG compression](site/public/shots/jpeg.webp) · [Pixelate](site/public/shots/pixel.webp) · [Sharpen](site/public/shots/sharpen.webp) · [Round avatar](site/public/shots/avatar.webp) · [White border](site/public/shots/border.webp) · [Screenshot](site/public/shots/screenshot.webp) |
| **Video and screen** (29) | [Recording](site/public/shots/capture.webp) · [YouTube → MP4](site/public/shots/ytvideo.webp) · [YouTube → MP3](site/public/shots/ytaudio.webp) · [TikTok → MP4](site/public/shots/tiktokvideo.webp) · [TikTok → MP3](site/public/shots/tiktokaudio.webp) · [Twitch → MP4](site/public/shots/twitchvideo.webp) · [Twitch → MP3](site/public/shots/twitchaudio.webp) · [Kick → MP4](site/public/shots/kickvideo.webp) · [Kick → MP3](site/public/shots/kickaudio.webp) · [Video frame](site/public/shots/frame.webp) · [Video to GIF](site/public/shots/gif.webp) · [Mute video](site/public/shots/mute.webp) · [Compress video](site/public/shots/compress.webp) · [Video speed](site/public/shots/speed.webp) · [Frame rate](site/public/shots/fps.webp) · [Video size](site/public/shots/vsize.webp) · [Rotate video](site/public/shots/turn.webp) · [Video crop](site/public/shots/vcrop.webp) · [Loop video](site/public/shots/repeat.webp) · [Convert to MP4](site/public/shots/mp4.webp) · [Clipping](site/public/shots/clipping.webp) · [Virtual Camera](site/public/shots/wificam.webp) · [Instagram → MP4](site/public/shots/instagramvideo.webp) · [Instagram → MP3](site/public/shots/instagramaudio.webp) · [Fit](site/public/shots/fit.webp) · [Reframe](site/public/shots/reframe.webp) · [Streamable → MP4](site/public/shots/streamablevideo.webp) · [Dailymotion → MP4](site/public/shots/dailymotionvideo.webp) · [X (Twitter) → MP4](site/public/shots/twittervideo.webp) |
| **Audio and voice** (19) | [Audio volume](site/public/shots/volume.webp) · [Extract audio](site/public/shots/extract.webp) · [Normalize audio](site/public/shots/normalize.webp) · [Reduce noise](site/public/shots/denoise.webp) · [Mono audio](site/public/shots/mono.webp) · [Audio speed](site/public/shots/tempo.webp) · [Bass boost](site/public/shots/bass.webp) · [Fade in](site/public/shots/fade.webp) · [Shorten pauses](site/public/shots/silence.webp) · [App mixer](site/public/shots/mixer.webp) · [Microphone](site/public/shots/microphone.webp) · [Voice Changer](site/public/shots/voice.webp) · [Virtual Microphone](site/public/shots/wifimic.webp) · [Wi-Fi Speaker](site/public/shots/speaker.webp) · [Record Voice](site/public/shots/narration.webp) · [Voice Split](site/public/shots/voicesplit.webp) · [Streamable → MP3](site/public/shots/streamableaudio.webp) · [Dailymotion → MP3](site/public/shots/dailymotionaudio.webp) · [X (Twitter) → MP3](site/public/shots/twitteraudio.webp) |
| **Utilities** (24) | [Auto clicker](site/public/shots/clicker.webp) · [Mega Converter](site/public/shots/mega.webp) · [Create QR code](site/public/shots/qr.webp) · [Password maker](site/public/shots/password.webp) · [UUID generator](site/public/shots/uuid.webp) · [Color picker](site/public/shots/color.webp) · [Unix time](site/public/shots/epoch.webp) · [Data size](site/public/shots/units.webp) · [Percentages](site/public/shots/percent.webp) · [Display colour](site/public/shots/display.webp) · [Phone transfer](site/public/shots/phone.webp) · [File link](site/public/shots/filelink.webp) · [Auto Sorter](site/public/shots/sorter.webp) · [Remote Touchpad](site/public/shots/touchpad.webp) · [Virtual Display](site/public/shots/second.webp) · [Disk map](site/public/shots/disk.webp) · [Uninstaller](site/public/shots/uninstall.webp) · [Duplicate](site/public/shots/duplicate.webp) · [Restore](site/public/shots/restore.webp) · [Limiter](site/public/shots/limiter.webp) · [Internet speed](site/public/shots/netcheck.webp) · [Documents & PDF](site/public/shots/paper.webp) · [Symbol library](site/public/shots/symbols.webp) · [Anti screen share](site/public/shots/antiscreenshare.webp) |
| **Text** (9) | [Word count](site/public/shots/count.webp) · [Letter case](site/public/shots/case.webp) · [Clean lines](site/public/shots/lines.webp) · [JSON formatter](site/public/shots/json.webp) · [Base64](site/public/shots/b64.webp) · [URL encoding](site/public/shots/urlencode.webp) · [Universal Clipboard](site/public/shots/clipboard.webp) · [Live OCR](site/public/shots/ocr.webp) · [Live Translator](site/public/shots/translate.webp) |
| **Time** (3) | [Stopwatch](site/public/shots/watch.webp) · [Countdown](site/public/shots/countdown.webp) · [Random picker](site/public/shots/draw.webp) |

</details>

<!-- /tools -->

## Start

1. [Download the setup](https://bloodtray.pranshubasak.site/#download) and run it. It needs no administrator rights. As it
   isn't signed, Windows may warn you: choose **More info**, then **Run anyway**. The website shows the SHA-256 for comparing.
2. For the video and sound tools, install [ffmpeg](https://ffmpeg.org):

   ```powershell
   winget install Gyan.FFmpeg
   ```

3. Start BloodTray, find a tool with <kbd>Ctrl</kbd> + <kbd>K</kbd>, and give it a star to keep it in **Favorites**.

> [!TIP]
> <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>F11</kbd> brings the window back from everywhere.

Your files stay on your PC. There is no account, and nothing is counted or reported. Tools that need the internet use it only
while you use them, and the [guide](docs/guide.md#privacy) names each one. Some tools need a helper, such as yt-dlp for
downloads. BloodTray asks before it fetches one, and compares its SHA-256 before every use.

## How fast is it?

Measured beside QUANT 1.27.0 on the same laptop, with the same files and the same ffmpeg.

<!-- numbers: written by docs/make-tools.mjs -->

Of 48 measured jobs BloodTray is faster at **44**, 4 are even. A few of them:

| | BloodTray | QUANT | |
|---|--:|--:|--:|
| **Word count**, counting 3.7 MB of text | 0.32 ms | 12.9 ms | 40.2 × |
| **Letter case**, 3.7 MB of text to ABC | 8.2 ms | 15.4 ms | 1.9 × |
| **Blur image**, a photo of 12 megapixels | 198 ms | 647 ms | 3.3 × |
| **Rotate image**, a photo of 12 megapixels | 170 ms | 231 ms | 1.4 × |
| **Convert to MP4**, 10 seconds of 1080p video | 1.60 s | 2.72 s | 1.7 × |
| **Duplicate**, 2,000 files with 500 copies | 126 ms | 230 ms | 1.8 × |
| **Disk map**, a folder with 42,000 files | 64.3 ms | 87.4 ms | 1.4 × |

| The program itself | BloodTray | QUANT |
|---|--:|--:|
| Memory while hidden in the tray | **2 MB** | 88 MB |
| Memory with the window open | 144 MB | **116 MB** |
| The program | **7.9 MB** | 16.9 MB |
| The download | **11.6 MB** | 147.7 MB |

Hidden, BloodTray hands its memory back to Windows until you open it again. QUANT needs less while its window is open, and its download already has ffmpeg, Node.js and yt-dlp in it. Measured on 2027-01-01 with BloodTray 1.1.0, on a 12th Gen Intel Core i7-1255U.

<!-- /numbers -->

[All numbers and how they were measured](docs/performance.md) · [Drag the two apps over each other](https://bloodtray.pranshubasak.site/compare) · [Measure it yourself](bench/README.md)

## Learn how it is made

[Blood](https://github.com/anomalyco/blood) is a brand-new language, and I wanted to know how it holds up in a real app. What I
learned is a free course: **[bloodtray.pranshubasak.site/learn](https://bloodtray.pranshubasak.site/learn)**. It goes from your first
line of Blood to threads, vector instructions and live sound, with experiments to play with and questions that come back until you know
them. No knowledge of Blood is needed.

| Document | What is in it |
|---|---|
| [User guide](docs/guide.md) | Installing, using, settings, keyboard, and what to do when something fails |
| [All 103 tools](docs/tools.md) | What each is for, how it works, and where its code is |
| [Architecture](docs/architecture.md) | The parts, how they talk to each other, and how to add a tool |
| [Performance](docs/performance.md) | The measurements, and where the speed comes from |
| [Building](docs/build.md) | Setting up, tests, the installer and the website |

## Build it

You need Windows 10 or 11, Blood 0.0.29, LLVM 19 or newer and the MSVC build tools. `setup.ps1` tells you what is missing and
how to get it.

```powershell
git clone https://github.com/PranshuBasak/BloodTray
cd BloodTray
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
tools\build.cmd
out\BloodTray.exe
```

The pages are in [app](app), each area has a package of its own, and the folders called `native` have the C++ that talks to
Windows. [Architecture](docs/architecture.md) is the best place to start reading.

## Known limits

- Recording, the phone tools and the limiter have run on few PCs so far. What was tried and what wasn't is in the
  [reports](docs/superpowers/plans).
- The version of yt-dlp is fixed. When a platform changes, a download can fail until the next version of BloodTray.
- Pictures can have up to 67 megapixels, the limit of Blood's `image` library.
- Controls that are scrolled out of view can't be reached with the Tab key.
- Blood is pre-alpha and changes often, so its version is pinned.

Found something else? [Open an issue](https://github.com/PranshuBasak/BloodTray/issues).

## Thanks and licence

BloodTray is under the [MIT license](LICENSE). It wouldn't exist without [QUANT](https://github.com/noqter/QUANT). It also uses
[Blood](https://github.com/anomalyco/blood), [U-2-Net](https://github.com/xuebinqin/U-2-Net),
[ONNX Runtime](https://github.com/microsoft/onnxruntime) and [Spleeter](https://github.com/deezer/spleeter). The
[licences page](https://bloodtray.pranshubasak.site/licences) lists everything.

<p align="center">
  <a href="https://www.producthunt.com/products/traylit"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1384097&amp;theme=light" alt="BloodTray on Product Hunt" height="44"></a>
  <a href="https://bank.bloodpkgs.org/"><img src="https://bank.bloodpkgs.org/badge/apps/traylit.svg" alt="BloodTray on BloodBank" height="44"></a><br>
  <a href="https://awesome-blood.pages.dev/projects/PranshuBasak/Traylit"><img src="https://awesome-blood.pages.dev/badges/PranshuBasak/Traylit.svg" alt="Listed on Awesome Blood"></a>
</p>
