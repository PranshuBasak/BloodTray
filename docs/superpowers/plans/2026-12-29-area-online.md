# Area "online": report

18 tools: 16 downloaders (YouTube, TikTok, Twitch, Kick, Instagram, Streamable, Dailymotion, X; each as MP4 and MP3), the speed test `netcheck` and the bandwidth limiter `limiter`. All 18 ids are in `ONLINE_PORTED`.

**The most important first:** one real download has run (see "Tried for real"), and none on the other platforms; no speed test against the public servers, and no limit has ever been switched on. The rest is tested against stand-ins only. See "Not tried".

## What there is

- **Downloads** are jobs of `traylit.engine` (`address.blood`, `download.blood`, `helpers.blood`), so the job page, cancel, progress, the output folder and the library work as for files. As in QUANT, yt-dlp is asked in up to three ways (best picture and sound, one file with both, only what can be fetched), each in a folder of its own. A video above the chosen height is made lower with ffmpeg.
- **Speed test**: the ping, then the download from the closest servers of two companies, then the upload. The transfers are WinHTTP in `online/native/lines.cpp`; what comes next is decided in Blood (`Check.step`). At most 150 MB come and 50 MB go, for about seven seconds each. It ends when its page is left.
- **Limiter**: the choice of the whole PC, an app or one process; the limit in Mb/s or MB/s; the graph of the last half minute; the list of who downloads. QUANT's shaper over WinDivert is in `online/native/limiter.cpp`.
- **Pages**: `app/online_download.blood`, `online_netcheck.blood`, `online_limiter.blood`, `online_limiter_page.blood`.

## Decisions

- An address is taken apart and put together anew for the tool's own platform: the scheme becomes `https`, only the parts that name the video are kept, each checked by its characters and length. Addresses with a user name, a port or another host are refused. The address is the last argument, after `--`.
- yt-dlp gets `--ignore-config --no-plugin-dirs --no-remote-components --no-cookies --no-cookies-from-browser --no-cache-dir`: no settings, no plugins and no browser is read. QUANT leaves out some of these.
- Temporary files of yt-dlp go into the work folder of the job, so a cancel leaves neither a process nor a half file. After a crash `app/leftovers.blood` removes the folder a day later.
- Node.js is only asked for by the YouTube tools. yt-dlp's own copy of a JavaScript runtime is switched off.
- `OnlineSys` is a Blood service with the C++ side (`OnlineNative`) behind it, because an `extern service` cannot be replaced in a test.
- The limiter runs in a second copy of Traylit with administrator rights. That copy checks the SHA-256 of the driver's two files again and copies them into a new folder in Program Files, where the user's other programs cannot write, before it loads them. It ends when the limit is switched off or Traylit is gone. What it could not remove, as Windows still held it, goes the next time.
- Windows' question for administrator rights is waited for on a thread of the shim, so quitting Traylit does not wait for the answer. A copy that is allowed too late ends by itself.
- A limit goes on while other pages show, is switched off on its page, and ends with the app. It is never switched on by itself, also not after a restart; only its numbers are kept (`limiter.app`, `limiter.kbps`, `limiter.unit`).

## Found and repaired in the second round

- A download of helpers that was cancelled just as the last byte came was kept. Now it is not.
- A speed test that failed did not show why until something else drew the page anew.
- A failed fetch of the helpers was only told in the banner, which cut the words off. Now the page has them whole.
- In the small window the results of the speed test ran into the line below.
- A failed transfer lost the number of its error.
- The list of the limiter did not tell screen readers how fast a program receives.
- Quitting waited for the answer to Windows' question.
- Two tests of the transfers hung, as WinHTTP keeps connections open for the whole process and the test server has one hand.

## Tests

`blood test`: `online` 24, `engine` 117, `core` 88, all of `app`. The downloads run against a small program in the place of yt-dlp (three ways, each error, cancel with a second process under the first, made lower with ffmpeg), the transfers against a server on 127.0.0.1, the limiter's arithmetic and filters directly, and the pages against `app/online_fake_tests.blood`: in English and Czech, in windows 476, 560, 820 and 980 points wide, small and large layout. All 18 pages were rendered in both widths and looked at.

Measured: the shaper holds 250 kB at 250 kB/s back for 0.93 to 2 s (the test's limits, QUANT's too); a cancelled download ends within a second.

## Tried for real

On 31 December 2026, with the user's consent: the app's own code fetched yt-dlp 2026.12.12 and Node.js v26.15.1 into `%APPDATA%\Traylit\Tools` (both digests right, 46 s with the build of the test), and then a clip of 150 s under Creative Commons from YouTube at 360p. The job ended well: its own check found a picture no higher than asked for, and the MP4 had 6,723,627 bytes, where yt-dlp had announced about 6,698,000 for picture and sound together. It was deleted before it was played, so nobody has looked at it or heard it.

## Not tried

- **A real download** on any platform but YouTube, and as MP3.
- **A real speed test**, which moves up to 200 MB.
- **The limiter with its driver**: WinDivert was not fetched, nobody was asked for administrator rights, no trace of Windows' network events was started, and the folder in Program Files was not made.
- The pages in the running window with a mouse. They were driven through `ui.Scene` and pictured.

## Known problems

- Platforms change, and yt-dlp with them: a fixed version stops working for some of them after weeks or months. A new version needs a new release of Traylit (`engine/helpers.blood`: version, size, digest).
- Private, age-restricted and sign-in videos cannot be downloaded, as no cookies are read. Instagram and X ask for a sign-in often.
- Some antivirus programs warn about WinDivert. The page says so.
- A shared UDP port, as browsers use for QUIC, is not limited for one app if another program has it too. QUANT does the same.
- While Windows asks for administrator rights, the page can only wait.

## Helper programs

| Program | Address | Size | SHA-256 | Licence |
|---|---|---|---|---|
| yt-dlp 2026.12.12 | `https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe` | 23,676,803 | `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6` | Unlicense; the exe holds parts under other licences, GPLv3+ among them |
| Node.js v26.15.1 | `https://nodejs.org/dist/v26.15.1/node-v26.15.1-win-x64.zip` | 41,382,715 | `d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e` (`node.exe`: `b1ace379282a421fdd144e7b4b6870bec23daba268f8919e3405b307d7c5500e`) | MIT, and those of its parts |
| WinDivert 2.2.2-A | `https://github.com/basil00/WinDivert/releases/download/v2.2.2/WinDivert-2.2.2-A.zip` | 405,137 | `63cb41763bb4b20f600b6de04e991a9c2be73279e317d4d82f237b150c5f3f15` (`.dll`: `c1e060ee…d9a2`, `64.sys`: `8da08533…ddc2`, as in QUANT) | LGPLv3 or GPLv2 |

They go to `%APPDATA%\Traylit\Tools`, only after the button that names them, their site and their size, with `curl.exe` of Windows over HTTPS only, and are checked each time before a download starts. ffmpeg is the one that the other tools use.

## Changes outside the area

- `engine/job.blood`, `run.blood`, `argv.blood`, `error.blood`: jobs of the kinds of the downloads and `helpers`, the per cent of a job (`process_all` has one more parameter), an environment for a program, new errors.
- `app/worker.blood`, `msg.blood`, `state.blood`, `update.blood`, `update_job.blood`, `update_tools.blood`, `draw_banner.blood`: the per cent, and a page whose input is an address.
- `app/leftovers.blood`: the folder `download` of a work folder, with anything in it.
- `app/startup.blood`: `environment()`. `app/main.blood`: the start of the limiter's copy (`--limiter`), the channel of the job's news, and `OnlineNative` with `OnlineSys.Live` among what `main` provides.

## For the README

- Save videos and their sound from YouTube, TikTok, Twitch, Kick, Instagram, Streamable, Dailymotion and X, up to 4K from YouTube. Only what is public and what you may save.
- Measure your connection: ping, download and upload.
- Limit how fast the PC, one app or one process downloads, and see who does. Needs an administrator and the driver WinDivert.

## For the privacy page

- **Downloads**: the address you enter goes from your PC straight to that platform, which sees your IP address as when you open the video. Traylit reads no cookies and no sign-ins of your browsers.
- **Helper programs**: when you press the button, your PC fetches yt-dlp and WinDivert from GitHub and Node.js from nodejs.org, once.
- **Speed test**: when you start it, your PC connects to servers of Cloudflare, OVH and Hetzner, and moves up to 200 MB of meaningless data.
- **Limiter**: everything stays on the PC. It counts bytes and reads no contents.
