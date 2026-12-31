# Architecture

How BloodTray is put together, for people who want to read or change the code. The
[course](https://bloodtray.pranshubasak.site/learn) teaches the same with examples and questions.

## In one picture

```mermaid
flowchart LR
    subgraph windowthread [The window's thread]
        window[Window] -- Msg --> update
        update -- changes --> state[(State)]
        state --> draw --> window
        update -- Ask --> asks[run_asks and main]
    end
    host[host: tray, keys, dialogs] -- events --> update
    asks -- orders --> workers[Workers: jobs, library, six areas]
    workers -- news --> update
    workers --> engine[engine] --> child[BloodTray --work]
    engine --> ffmpeg
    workers --> native[C++ of each area] --> win[Windows]
```

Something happens and becomes a **message**. `update` changes the **state** and returns **wishes**. `draw` shows the state.
Workers carry out what takes time, and their answers are messages again.

## Packages

| Package | What it does | Allowed to touch |
|---|---|---|
| [core](../core) | Texts, numbers, colours, the catalogue of tools, settings | Nothing (`caps: []`) |
| [pictures](../pictures) | Reading, changing and saving pictures, QR codes | Threads |
| [vision](../vision) | PDF pages, OCR of files, neural networks, the Recycle Bin | Windows, through C++ |
| [engine](../engine) | Jobs that make a file out of another one | Files, processes |
| [files](../files) | Disk map, duplicates, sorter, uninstaller, restore | Files, Windows |
| [desk](../desk) | Display colours, clicker, cover, screenshots, reading the screen | Windows |
| [record](../record) | Recording and clipping | Windows |
| [sound](../sound) | Mixer, microphone, voice changer, recorded speech | Windows |
| [link](../link) | Everything with a phone, and the file link | Node.js, Windows |
| [online](../online) | Speed test, limiter | The network, Windows |
| [host](../host) | Tray icon, shortcut, dialogs, clipboard, window | Windows |
| [app](../app) | The window and all pages | All of the above |
| [probe](../probe) | Tries the C++ side for real, by hand | |
| [bench](../bench) | The speed test beside QUANT | |

Dependencies go one way: `app` knows the others, and `core` knows nobody.

What a function needs from outside stands in its first line, `needs { std.sys.Fs }`, and the compiler checks it. What a
package may need at most stands in its `package.blood`.

## Rules that hold everywhere

1. **Decisions in Blood, calls in C++.** The folders `native` only call Windows and report.
2. **`update` is pure.** It has no `needs`. So a test can play a whole visit without a window.
3. **Nothing slow on the window's thread.** Work goes to a worker, over a channel.
4. **First the way back, then the way in.** A work folder is removed however a job ends. The sorter writes its list before it
   moves a file. A watch is ready before the display changes.
5. **Never replace, never delete for good.** Results take a free name, and removing means the Recycle Bin.
6. **What comes from outside is checked before use:** options, paths, file names, addresses, lines from a phone.
7. **Every text in two languages**, side by side in the code: `tr(en, "česky", "English")`.

## From the start to the window

[app/main.blood](../app/main.blood), in this order:

1. Is this a child for one job (`--work`), the limiter's copy, or the watch of a display? Then do only that.
2. Is another copy running? Ask it to show itself, and end.
3. Put the icon into the tray, so that a second start finds this copy.
4. Read the settings, or take over those of Traylit or QUANT.
5. Read the catalogue and draw all icons onto one sheet.
6. Start the workers with `fork`, inside a `scope` that waits for all of them at the end.
7. Open the window and run the loop.

## The loop

Each turn of `show` in [main.blood](../app/main.blood): take events of Windows and news of the workers, send each through
`update`, carry out what it asks for, and let the library draw if anything changed. Between two turns it sleeps:

| When | At most |
|---|---|
| A job runs, or a page shows something live | 50 ms |
| Nothing has happened for two seconds | 250 ms |
| The window is hidden | 500 ms, and memory goes back to Windows |

Keys, the tray, dropped files and shortcuts wake it at once.

## A job

[engine/job.blood](../engine/job.blood) is the way that all tools take that make a file:

```mermaid
sequenceDiagram
    participant W as Worker
    participant F as Work folder
    participant T as ffmpeg or child
    participant R as Your folder
    W->>W: check option, file and name
    W->>F: make .bloodtray-123
    W->>T: start, without a window
    loop every 50 ms
        W->>W: cancelled?
    end
    T->>F: write the result
    W->>R: give it a free name (hard link)
    W->>F: remove, however it ended
```

Pictures are made by a second BloodTray: `BloodTray.exe --work <kind> <option> …`. A broken file can only end that one.

## Threads

- One for the window.
- One for jobs, one for the library and pictures of files.
- One for each area. Some of these start more: `desk` has six, `files` four.
- Pictures are shared out among all processors by `par_for_chunks_mut` and `par_map_dynamic`.
- C++ has threads of its own where Windows wants them: one for the tray icon, one for each stream of sound.

Threads don't share data. They send each other values over channels. The exceptions are single numbers, such as the flag
that cancels a job, which are atomics.

## Where data lies

| What | Where |
|---|---|
| Settings | `%APPDATA%\BloodTray\preferences.json` |
| Fetched helpers | `%APPDATA%\BloodTray\Tools` and `Models` |
| Small pictures of the library | `%APPDATA%\BloodTray\thumbs` |
| Results | `Downloads\BloodTray`, or the folder you chose |
| The catalogue of tools, icons, pages for the phone | `assets`, beside the program |

## Adding a tool

1. Add it to `assets/en.json` and `assets/cs.json`, and its drawing to `assets/icons.json`.
2. Put its id into the list in [core/catalog.blood](../core/catalog.blood).
3. Write what it does:
   - a text tool: a branch in `transform`, [core/text.blood](../core/text.blood)
   - a picture tool: a branch in `apply`, [pictures/filters.blood](../pictures/filters.blood)
   - an ffmpeg tool: its arguments in [engine/argv.blood](../engine/argv.blood)
   - anything else: a page in the area it belongs to
4. Test it: the function, the page in both languages, and what happens when it fails.
5. Describe it in [site/content/how.json](../site/content/how.json), and run `node docs/make-tools.mjs`.

## Why it is as it is

The [decisions](../site/content/learn/decisions.mdx) of the course list the larger choices with their price.
