# User guide

- [Install](#install)
- [The window](#the-window)
- [The tray icon](#the-tray-icon)
- [Working with files](#working-with-files)
- [The library](#the-library)
- [Settings](#settings)
- [What some tools need](#what-some-tools-need)
- [Keyboard](#keyboard)
- [Privacy](#privacy)
- [When something doesn't work](#when-something-doesnt-work)
- [Remove it](#remove-it)

Each single tool is described in [All 103 tools](tools.md).

## Install

BloodTray runs on Windows 10 and 11, on x64 processors with AVX2. That is nearly every PC since 2013.

1. Get the setup from the [website](https://bloodtray.pranshubasak.site/#download) or from the
   [releases](https://github.com/PranshuBasak/BloodTray/releases/latest).
2. Start it. It installs for you alone and asks for no administrator rights.
3. Windows may say that it protected your PC. That is because the setup isn't signed: a certificate costs money every
   year. Choose **More info** and then **Run anyway**. To be sure that you have the right file, compare its SHA-256 with
   the one on the website:

   ```powershell
   Get-FileHash .\BloodTray-1.1.0-setup.exe
   ```

There is also a zip. Unpack it anywhere and start `BloodTray.exe`. Keep the folders `assets` and `models` beside it.

For the video and sound tools you need [ffmpeg](https://ffmpeg.org) as well:

```powershell
winget install Gyan.FFmpeg
```

Then quit BloodTray from the tray icon and start it again, so that it finds ffmpeg.

## The window

At the left are the pages: **Tools**, **Favorites**, **Library**, your **Output** folder, **Settings** and the language.

- **Find a tool:** Ctrl+K, then type. The search knows other words too: "shrink" finds Compress video.
- **Categories:** All, Online, Media, Images, Other. Some have groups inside.
- **Favorites:** click the star on a card.
- **Hide a tool:** right-click its card. In the settings you can bring it back.
- **Small or large:** Ctrl+M switches between the wide window and a narrow one that fits beside a game. All tools are in
  both.

Esc goes back one step. On the first page it hides the window.

## The tray icon

Closing the window doesn't end BloodTray. It waits beside the clock, with about 2 MB of memory. To bring the window back,
click the icon, press **Ctrl+Alt+F11** or start BloodTray again.

A right click on the icon opens a menu:

| Entry | What it does |
|---|---|
| Open | Shows the window |
| Screenshot | Freezes the screen so that you can choose an area |
| Switch size | Wide or narrow window |
| Output | Opens the folder with your results |
| Anti screen share | Covers the screens for captures, or takes the cover away |
| Quit | Ends BloodTray |

If the icon is hidden behind the small arrow, drag it out beside the clock.

## Working with files

1. Open a tool and drop a file on it, or click **Choose a file**. Many tools take several files.
2. Choose the setting. The one that suits most cases is already chosen.
3. Press the button. You can use other pages meanwhile, and **Cancel** at any time.

Your original is never changed, and a result never replaces another file. If the name is taken, it becomes `name (2)`.

Results go to `Downloads\BloodTray`, sorted into `Images`, `Videos`, `Audio`, `Documents`, `Clips`, `Recordings`,
`Voice` and `Phone`. You can choose another folder in the settings.

## The library

The library shows everything in the output folder, the newest first, with small pictures.

- Click a file to select it, and Ctrl+A for all.
- Rename, copy, export to another folder, or move to the Recycle Bin.
- Pictures open in BloodTray, with ← and → for the next one. Everything else opens in your usual program.

## Settings

| Setting | What it does |
|---|---|
| Language | English or Czech |
| Output folder | Where results go |
| Tool order | Default, favorites first, most used or alphabetical |
| Hidden tools | Brings hidden tools back into the menu |
| Show file when finished | Opens the output folder with the new file selected |
| Always on top | Keeps the window above others |
| Start with Windows | BloodTray waits beside the clock after you sign in |

They are kept in `%APPDATA%\BloodTray\preferences.json`. On the first start BloodTray takes over the settings of Traylit,
its former name, or else those of QUANT, which it only reads.

## What some tools need

Nothing is fetched without asking. The page of the tool says what is needed, from where, and how large it is.

| Tools | Need | How you get it |
|---|---|---|
| Video, sound, Mega Converter | ffmpeg | `winget install Gyan.FFmpeg`, or put `ffmpeg.exe` and `ffprobe.exe` into a folder `tools` beside BloodTray |
| Downloads | yt-dlp | A button on the page |
| YouTube, and all phone tools | Node.js | A button on the page |
| Voice Split | The Spleeter models, 49 MB | A button on the page |
| Limiter | The driver WinDivert, and administrator rights while it runs | A button on the page |
| Word and Excel to PDF | [LibreOffice](https://www.libreoffice.org) | You install it |
| Smaller PDF | [Ghostscript](https://ghostscript.com) | You install it |
| Restore | [Windows File Recovery](https://apps.microsoft.com/detail/9n26s50ln705) | From the Microsoft Store |
| Phone or voice changer as a microphone in other programs | [VB-CABLE](https://vb-audio.com/Cable/) | You install it |
| Phone as a camera in other programs | [OBS Studio](https://obsproject.com) | You install it |
| Text from scans, Live OCR | A language of Windows' own reader | Settings > Time & language > Language |

What BloodTray fetches is always one fixed version, and its SHA-256 is compared before each use.

## Keyboard

| Keys | What they do |
|---|---|
| Ctrl+Alt+F11 | Show the window, from everywhere |
| Ctrl+K | Find a tool |
| Ctrl+M | Wide or narrow window |
| Esc | Back, or hide the window |
| Ctrl+A | Select everything in the library or in a text |
| ← → | The next picture |
| Arrow keys | Pixel by pixel in Color Finder |
| Ctrl+Alt+F12 | Put the colours of the display back |
| F6 | Stop the auto clicker, and take the cover away |

For screenshots, recording and clips you choose shortcuts on their pages.

## Privacy

There is no account, no advertising, and nothing is counted or reported. Your files stay on your PC. Only these tools go
online, and only while you use them:

- **Downloads** fetch the video from the platform you chose.
- **Internet speed** exchanges test data with public servers.
- **Live Translator** sends the text, not the picture, to Google's translation service, after you agreed.
- **File link** sends the file you chose through ppng.io.
- The **phone tools** use your home network, not the internet.

The [privacy page](https://bloodtray.pranshubasak.site/privacy) has all the details.

## When something doesn't work

**A video or sound tool says that ffmpeg is missing.** Install it (see above), quit BloodTray from the tray icon, and
start it again.

**A download fails.** Platforms change often, and BloodTray uses a fixed version of yt-dlp. It may work again with the next
version. Videos that need a sign-in can't be downloaded.

**The phone can't open the page.** PC and phone must be in the same network. Some routers keep devices apart, mostly in
guest networks. Windows may also ask once whether Node.js may use the network: allow it for private networks.

**The phone warns about the certificate.** That is expected. No authority knows your PC. The page in BloodTray shows the
fingerprint, if you want to compare it.

**The colours of the screen are wrong.** Press Ctrl+Alt+F12.

**A PDF or scan gives no text.** Windows needs the language of the text: Settings > Time & language > Language, then add
it with its optional features.

**There are folders called `.bloodtray-` and a number in the output folder.** They are left over from a crash.
BloodTray removes them at a start once they are a day old.

Something else? [Open an issue](https://github.com/PranshuBasak/BloodTray/issues) and say what you did, what you expected
and what came instead.

## Remove it

Quit BloodTray, then use Settings > Apps > Installed apps in Windows. Your results in `Downloads\BloodTray` stay. The
settings and fetched helpers are in `%APPDATA%\BloodTray`; delete that folder if you don't want them any more.
