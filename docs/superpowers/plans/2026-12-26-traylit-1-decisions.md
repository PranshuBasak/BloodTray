# Traylit plan 1: decisions and open items

Decisions made while building plan 1, and small issues left open on purpose. Any of them can be changed.

## Decisions you might want to change

| Decision | Why | If you disagree |
|---|---|---|
| First start follows the Windows language (Czech or Slovak gives Czech, otherwise English) | QUANT always starts in Czech | One line |
| "Show in folder" opens Explorer; "Output" and "Open folder" use your folder program (File Pilot on this PC) | File Pilot cannot select a file when asked | File Pilot for both, but without selecting the file |
| A countdown that ends in the tray shows a silent Windows notification | QUANT gives no sign at all | Remove it, or add a sound |
| QUANT's settings are imported, but not its default folder `Downloads\QUANT` | Keeps the two apps' results apart | Share the folder |
| `ordered` skips the home-page groups on Favorites and while searching | Same as QUANT | none |
| If the tray icon cannot appear, closing the window quits the app | Otherwise the app would be hidden with no way back | none |
| Only the item that is wrong in a settings file is dropped, not the whole field | Loses less of your data than QUANT does | none |

## Changes to the plan

- **Our own text box (Task 15).** Blood 0.0.23's multi-line editor accepts no typing on Windows. After two rounds of patching it was redesigned to use exact character widths everywhere.
- **Our own file dialogs (Task 14).** Blood's `ui.desktop` package does not compile on this PC.
- **Icons (Task 13)** were missing from the plan.
- The probe program is its own package, so the Windows helper stays free of UI code.
- The state holds both language catalogues, the hovered card and whether the tray icon is up, so `update` stays free of side effects.
- Compact cards show descriptions, and the card menu is text only, both like QUANT. The plan was wrong about them.
- Icons are drawn once for each colour they are used in.
- Formatting JSON gives up above 16 MB of output, to bound memory.
- The 20 media tools are tested with the options whose results the plan names; every other option is covered by argument tests.
- Commits name the model that wrote them.
- "Start with Windows" and a saved window position were missing from the roadmap and are now in plan 7.

## After the full check of all 103 tools

Found by using the finished app, and fixed on branch `traylit-1-fixes`. Where these differ from QUANT, that is on purpose.

- Entering a number box, by click or Tab, selects the number.
- The mouse wheel follows the Windows setting: 100 points for its usual 3 lines. Blood scrolls 24 points for each notch, whatever Windows is set to.
- A search lists the tools with the closest titles first, also for Enter. QUANT keeps its fixed order, so 7 English titles opened another tool.
- Ctrl+K in an open search selects its text.
- Cards of tools that are not there yet say "Soon". The word goes by itself as tools are added to `PORTED`.
- A damaged file is called that, in place of ffmpeg's own words.
- In English, results get English names ("smaller", "volume", "audio"). QUANT always uses Czech ones.
- Choices keep the catalogue's order, from the least to the most. QUANT sorts them by their internal values.
- An ended countdown is named in its banner.
- x264 gets 8 threads. QUANT gives it 4, and 6 for Compress video.
- A clock that runs while another page shows no longer redraws the window.

## Known limits

- Controls scrolled out of view cannot be reached with the Tab key (Blood 0.0.23). Planned for plan 7.
- A crash inside a job ends the app at once. The next start removes its leftover folder once it is a day old.
- While the window is dragged or resized, job results and timers wait.
- `Traylit.exe` has no icon of its own in Explorer, because Blood cannot add one. Planned for plan 7.
- Settings are written on the UI thread, so a very slow settings folder could cause a stutter.
- On drives without hard links (such as exFAT USB sticks), a crash in the middle of a copy can leave a hidden temporary file.
- Leap seconds show the next second, where QUANT shows `:60`.

## Small open items

None of these loses data. The final review looked at each one and advised leaving it.

- **Setup:** an old reference clone is not updated by itself; project folders with `[` or `]` in the name; a failure in Microsoft's `vcvars64` script is not explained; the version is written in two places.
- **Text tools:** rare Greek final-sigma cases; a leading `+` in Unix time reads as seconds, where QUANT reads milliseconds; the JSON limit counts the document itself too.
- **Settings:** only the latest damaged file is kept; a file saved with a byte-order mark counts as damaged.
- **Jobs:** a hand-typed output folder ending in a dot or space keeps its work folder; a log file that cannot be created is reported as "Can't start ffmpeg.exe"; the clean-up after a failed flush goes by file name.
- **Home page:** the hover highlight can lag after a fast pointer jump or after starring; header icons do not brighten on hover.
- **Text box:** very large areas full of different Chinese or Japanese characters can exceed Blood's measuring limit; a paste answered late could land at the old cursor; the remembered column can reset after leaving a page.
- **Random draw:** if the clipboard refuses a cut, the list comes back but the drawn result does not.
- **Folders:** a folder program registered in an unusual way is not detected; names ending in a dot or space cannot be shown.
- **Sign-out:** if a hidden countdown ends in the same moment, the last settings save could be missed.
- **Tests:** no check of which icon is drawn where, of the gradient's direction, or of whole symbol groups.
