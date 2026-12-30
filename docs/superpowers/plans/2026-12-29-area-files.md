# Area "files": disk map, uninstaller, duplicates, restoring, sorter

Branch `area-files`, 31 December 2026, Blood 0.0.28. Reference: `src/storage.rs`, `src/rescue.rs`, `src/sorter.rs`, `src/system.rs`, `src/workshop.rs`. (`src/extras.rs` has only filters for media files, which Traylit has already.)

## What works

| Tool | What it does |
|---|---|
| `disk` | Scans a drive or a folder, shows it as a map (zoom, drag, keyboard) and as a list with search and the 500 largest files. One file or folder can be shown in Explorer, its path copied, or moved to the Recycle Bin after a question. Leads to the uninstaller for the program a folder belongs to, or for the programs inside it. |
| `uninstall` | Lists the programs of the three registry lists, starts the removal after a question, then looks for folders with exactly the program's name and moves them to the Recycle Bin one by one, each after a question. |
| `duplicate` | Finds exact copies (size, first 64 KB, then SHA-256 of all) and, if wanted, pictures and videos that look alike. Only shows them; it removes nothing. |
| `restore` | Writes the command for Microsoft's Windows File Recovery and starts it, opens its page in the Store, opens the Recycle Bin. |
| `sorter` | Previews where the files of a folder would go by rules, moves them after a question, and takes sortings back, the last one first, also after a restart. Profiles of rules as in the reference. |

## Rules that protect files

- `files/guard.blood` decides, and is asked when something is listed **and again when it is done**. Refused: Windows, Program Files, ProgramData, other users' folders, the profile and its main folders, roots of drives, this app, anything with the attribute "system", and `Windows.old` and the like. Without the known folders of Windows everything is refused. Paths that Windows could read in another way (`..`, `/`, short names, trailing dots, streams, `\\?\`) are refused.
- Links and junctions are never followed, neither by a scan nor on the way to a file.
- A file or folder is known by its volume, number and time of creation, not by its path. Another one with the same name stays.
- Right before a folder goes to the Recycle Bin it is weighed again. It stays if it is larger than the bin, has something online in it, or is more than a tenth and 100 MB larger than what the user agreed to.
- Windows is asked for the Recycle Bin only. If it says that it would delete for good, the shim stops it.
- The sorter writes down what it is about to move before it moves anything, never replaces a file, and moves only the very files of the preview.

## Decisions

- **The command line of an uninstaller.** As in the reference, only two are started by Traylit: Windows Installer with the program's code (`msiexec /x {code}`), and an `unins*.exe` in the program's own folder that is registered without arguments, which is started just so. Every other command is not run at all: the settings of Windows open, where the user removes the program. Before a start the registry is read again, and the entry must be the same.
- **Leftovers in Program Files** are shown and can be opened, but Traylit does not move them (the reference does). The plan refuses Program Files.
- **OneDrive.** Its folders carry a reparse tag, so the reference takes them for links. On a PC whose desktop is in OneDrive, as on this one, the sorter would then refuse the desktop and the map leave out most of the user's files. Traylit tells the two apart by the tag. Files that are only online are on the map without a size and are never fetched. **Nothing of an online storage is moved to the Recycle Bin**: it would go from every device, and the page says to use Explorer.
- **Undo and files that are gone.** In the reference one deleted file holds up all earlier sortings for good. Here the first try keeps it, and a second one that finds only files that are gone gives them up.
- The colours of the map are the reference's without the green.

## Found and mended in this round

The names on the map were painted half a map too low (`Pin.Center` of `ui.PaintText` counts from the middle of all that is painted on). A folder dropped on the page while something was on its way to the Recycle Bin started a scan. The weighing of leftovers went on for up to 20 seconds after the app was closed.

## Measured (release build, other agents working at the same time)

- Scan of `C:\Program Files`: 157,538 entries in 3.8 s. `C:\ProgramData`: 24,179 in 0.5 s. `C:\Windows`: 345,535 in 14 to 16 s, and 12.5 s to weigh it.
- The very first run of that measurement failed, and I had not kept its message. It did not happen again in two runs. It fits the test runner's time limit with a cold cache, but that is a guess.
- The rectangles for the map of `C:\Windows`: 3 ms.

## Not tried

- **No real uninstaller, `msiexec`, `ms-settings:` page or Windows File Recovery has been started.** The tests note what would be started.
- The way into the Recycle Bin was tried with one small file and one small folder of the test's own, which it takes out again. Not tried: something larger than the bin, a drive without one, a bin that is switched off. The sizes are tested as arithmetic. That Windows announces a deletion for good, which the shim stops, rests on its documentation.
- The sorter on a real desktop, and anything inside a real OneDrive folder. Only the attributes of this PC's desktop were read; the tests use the attribute "offline" on their own files, and made-up tags.
- The pages by hand in the open window. They were pictured and driven through the tests.
- A whole drive, and a slow, removable or unplugged one.

## Known problems

- The reference shows a button "Resume disk map" with the progress on its overview of tools. Traylit has none, as that page is not of this area: a scan goes on, and shows again when the tool is opened.
- Sizes are logical. Files with several names, as in `C:\Windows\WinSxS`, count once for each name, and compressed ones in full, as in the reference.
- Two hard links to one file are listed as copies, as in the reference.
- The window waits at its end for a shell window that asks for administrator rights, if one is open.

## Outside the area

`app/main.blood` (one line: the pictures of these pages are filled with made-up files), `app/state.blood` and `app/update_settings.blood` (the answer of the folder dialog goes to the tool that asked).

## Helper programs

None is downloaded. Similar videos need `ffmpeg`, which Traylit finds as for its other tools. Windows File Recovery is installed by the user from <https://apps.microsoft.com/detail/9n26s50ln705>.

## For the README

- Disk map: see what fills a drive, and move it to the Recycle Bin.
- Uninstaller: remove programs and look for what they leave.
- Duplicate: find exact copies, and photos and videos that look alike.
- Restore: bring back deleted files with Microsoft's Windows File Recovery.
- Auto Sorter: tidy the desktop or downloads by your own rules, with undo.

## For the privacy page

These five tools send nothing. The list of the last sortings (names of files and folders) is kept in `%APPDATA%\Traylit\sorter-history.json` on this PC only. The Store page opens in the browser or the Store only when its button is pressed.
