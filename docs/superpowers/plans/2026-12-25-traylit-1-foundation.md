# Traylit plan 1: foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Traylit, a Windows app written in Blood that opens like QUANT, lists all 103 tools, runs 39 of them, and keeps settings, tray, hotkeys and cancellable jobs working.

**Architecture:** Four Blood packages. `traylit.core` is pure logic, `traylit.engine` runs ffmpeg jobs, `traylit.host` is a thin C++ shim for Windows features Blood's UI lacks, and `traylit.app` holds the UI state, drawing and `main`. One worker task runs jobs and reports to the window through a channel that the UI polls every 50 ms.

**Tech Stack:** Blood 0.0.23, `ui` and `ui.app` from the same release, LLVM 23.1.7, MSVC Build Tools, Windows SDK 10.0.26100 from NuGet, ffmpeg.

**Spec:** the original source at commit `4d9a823c13bc51b5db1326f2fc35e24f56b58af8`, cloned by Task 1 into `.reference/quant`, plus the [roadmap](2026-12-25-traylit-roadmap.md). `ref:` below means a path in that clone.

## Global Constraints

- Blood is pinned to `0.0.23` in `workspace.blood`. Never upgrade it inside a task.
- The app's name is **Traylit**: window, tray, executable, data folder and new file names. `QUANT` appears only for the original app, its old files and its settings import.
- Windows 10/11 x64 only.
- Run every `blood` command as `tools\b.cmd blood ...`. Without it, clang finds neither the MSVC libraries nor a new enough SDK.
- Before writing Blood, read `%USERPROFILE%\.blood\share\blood\skill\SKILL.md` and its `references\traps.md`. Look up signatures with `blood show` and `blood map --sig`. Do not guess them.
- Every user-visible string exists in English and Czech, copied from the reference.
- Data folder is `%APPDATA%\Traylit`. `%APPDATA%\QUANT` is only ever read.
- Never overwrite a user's file. Results get ` (2)` to ` (9999)` suffixes.
- Do not use Blood's TLS or crypto packages. `std.sys.Random` (the Windows random generator) is allowed.
- No auto-updater and no network access in this plan.
- `LICENSE` is the reference file, unchanged.
- Finish each task with `blood check`, `blood lint` and its tests passing, then commit.

## Facts learned from the spikes

- A `fork { ... }` body cannot `return`. Put the worker loop in its own function. A `fork` result is linear, so close the job channel and then call `join_ok()`.
- `IoChild` is linear. Use `let r = try child.wait_within(..)`, then `child.abort()`, then `r?`. `abort` kills the whole process tree.
- A closure in an `if` condition does not parse. Bind it with `let` first.
- `v.on_input` attaches to the node that was just closed, so call it after a container's block.
- Right-clicks never reach Blood's UI on Windows. They come from the shim.
- `$` starts interpolation in strings. Use `r"..."` for text containing `$`.
- C++ sources take `-std=c++20`. `-fexceptions` is refused and not needed.
- Expect 20 to 40 s for a UI build and up to 90 s for the first package download.

## Review Focus

1. **File names with accents, spaces and `&`** (`příliš dlouhý název & mezery.mp4`): the job works and the result keeps the name. Test in Task 7.
2. **A damaged settings file, or one with fields this version does not know:** the app starts, unknown fields survive a save, and a damaged file is kept as `preferences.damaged.json`. Test in Task 4.
3. **Closing or cancelling during a job:** no ffmpeg process and no `.traylit-*` folder is left. Test in Task 7.
4. **ffmpeg is not installed:** the tool says "Can't start ffmpeg.exe" and the app keeps working. Test in Task 7.
5. **Opening the app twice:** the second start shows the first window and exits. Test in Task 8.

## Files

| Path | Responsibility |
|---|---|
| `workspace.blood`, `*/package.blood` | Members, toolchain pin, dependencies |
| `tools/setup.ps1`, `tools/b.cmd` | Fetch the SDK and reference; run a command in the build environment |
| `tools/gen_case.py` | Generates `core/case_table.blood` |
| `assets/en.json`, `cs.json`, `mark.png`, `icon.ico` | Copied unchanged from the reference |
| `core/text.blood`, `json_format.blood`, `case.blood`, `number.blood` | Pure text tools |
| `core/live.blood` | Tools that need time or randomness |
| `core/color.blood`, `clock.blood`, `symbols.blood` | Colour maths, stopwatch state, symbol groups |
| `core/catalog.blood`, `prefs.blood` | Tool list, search and order; settings |
| `engine/error.blood`, `argv.blood`, `run.blood`, `publish.blood`, `job.blood` | Errors, ffmpeg arguments, process runner, result files, whole job |
| `host/host.blood`, `host/native/host.cpp` | Windows shim |
| `app/theme.blood`, `state.blood`, `update.blood` | Colours, state and messages, message handling |
| `app/draw_shell.blood`, `draw_home.blood`, `draw_text.blood`, `draw_color.blood`, `draw_job.blood`, `draw_settings.blood` | One page family each |
| `app/main.blood` | Wiring only |

---

### Task 1: Toolchain and empty workspace

**Files:** Create `tools/setup.ps1`, `tools/b.cmd`, `workspace.blood`, `core/package.blood`, `core/core.blood`, `core/core_tests.blood`, `assets/*`, `LICENSE`, `README.md`, `.gitignore`, `.gitattributes`

**Interfaces:**
- Produces: `tools\b.cmd <command>`, which runs a command in the build environment; `.reference/quant`; package `traylit.core` with `caps: []`.

- [ ] **Step 1:** `git init` in the project root. `.gitignore`: `.toolchain/`, `.reference/`, `*.exe`, `*.pdb`, `out/`. `.gitattributes`: `* text=auto eol=lf`, `*.cmd eol=crlf`, `*.ps1 eol=crlf`, and `*.png` and `*.ico` as `binary`.
- [ ] **Step 2:** Write `tools/setup.ps1` (Windows PowerShell 5.1, safe to run again). It must:
  - stop with the exact install command if `blood --version` is not `0.0.23`, if `%ProgramFiles%\LLVM\bin\clang.exe` is missing or older than 19 (`winget install LLVM.LLVM`), or if `vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64` finds nothing;
  - download these packages from `https://api.nuget.org/v3-flatcontainer/<id>/<version>/<id>.<version>.nupkg` at version `10.0.26100.9457`, check the SHA-256, and unpack them into `.toolchain\sdk` and `.toolchain\sdk-x64`:

    | id | SHA-256 |
    |---|---|
    | `microsoft.windows.sdk.cpp` | `1c8b332abba402808880ddba4d70e663f834ded44cf4771a2c191e9485e7cdcd` |
    | `microsoft.windows.sdk.cpp.x64` | `52bd17c63d3b6d268f385c358f34d0eb595b9c1deb3273855abd2ec5c095d132` |

  - clone the reference into `.reference\quant` and check out the pinned commit.
- [ ] **Step 3:** Write `tools/b.cmd`. It calls the found `vcvars64.bat`, then sets the variables below, where `%VC%` is `%VCToolsInstallDir%`, `%K%` is `.toolchain\sdk\c\Include\10.0.26100.0` and `%L%` is `.toolchain\sdk-x64\c`:
  - `INCLUDE=%VC%include;%K%\ucrt;%K%\um;%K%\shared;%K%\winrt;%K%\cppwinrt`
  - `LIB=%VC%lib\x64;%L%\ucrt\x64;%L%\um\x64`
  - `WindowsSdkDir=<.toolchain\sdk\c\>`, `WindowsSDKVersion=10.0.26100.0\`
  - `BLOOD_CACHE_DIR=%USERPROFILE%\.blood\cache`
  - `PATH` starting with `%USERPROFILE%\.blood\bin;%ProgramFiles%\LLVM\bin`

  It then runs `%*` and passes on the exit code.
- [ ] **Step 4:** `workspace.blood` is `Workspace { members: ["core"], toolchain: "0.0.23" }`. Later tasks add members. Add to `core/core.blood`: `pub const VERSION: str = "0.1.0"`, and a test that it equals `"0.1.0"`.
- [ ] **Step 5:** Copy the four assets and `LICENSE` from the reference. `README.md` says what this is, that Traylit is a rewrite of `noqter/QUANT` in Blood, how to run `tools\setup.ps1` and `tools\b.cmd blood test`, and that Blood is pre-alpha.
- [ ] **Step 6:** Run `powershell -File tools\setup.ps1` twice. Expected: exit 0 both times, with no downloads the second time.
- [ ] **Step 7:** Run `tools\b.cmd blood test core`. Expected: `passed=1 failed=0`.
- [ ] **Step 8:** Commit `chore: set up the Blood workspace and toolchain`.

### Task 2: Pure text tools

**Files:** Create `tools/gen_case.py`, `core/case_table.blood` (generated), `core/case.blood`, `core/number.blood`, `core/json_format.blood`, `core/color.blood`, `core/text.blood`; Test `core/text_tests.blood`

**Interfaces:**
- Produces, in `traylit.core`:
  - `pub fn transform(id: str, input: str, mode: str, n: f64, en: bool) -> Option<str>` for `count case lines json b64 urlencode color units percent`; `.None` means invalid input
  - `pub fn upper(s: str) -> str`, `pub fn lower(s: str) -> str`
  - `pub fn show_f64(x: f64) -> str`
  - `@derive(Copy, Eq) pub struct Rgb { pub r: u8, pub g: u8, pub b: u8 }`
  - `pub fn parse_rgb(s: str) -> Option<Rgb>`, `pub fn hex(c: Rgb) -> str`, `pub fn contrast(a: Rgb, b: Rgb) -> f64`, `pub fn grade(ratio: f64, en: bool) -> str`, `pub fn shades(c: Rgb) -> Vec<Rgb>`, `pub fn gradient_css(angle: u32, a: Rgb, b: Rgb) -> str`

- [ ] **Step 1:** Write the failing tests. One table test for `transform(id, input, mode, n, true)`:

| id | input | mode | n | expected |
|---|---|---|---|---|
| count | `a b` | | 0 | `3 characters · 2 words · 1 line` |
| count | (empty) | | 0 | `0 characters · 0 words · 0 lines` |
| case | `a` | ABC | 0 | `A` |
| case | `příliš žluťoučký` | ABC | 0 | `PŘÍLIŠ ŽLUŤOUČKÝ` |
| case | `straße` | ABC | 0 | `STRASSE` |
| case | `don't STOP, it’s 'fine'` | Abc | 0 | `Don't Stop, It’s 'Fine'` |
| lines | `a\nb\na` | Unique | 0 | `a\nb` |
| json | ` [7] ` | Minify | 0 | `[7]` |
| json | `{"b": 12345678901234567890123, "a": [ ], "c": "x\" { : , y"}` | Minify | 0 | `{"b":12345678901234567890123,"a":[],"c":"x\" { : , y"}` |
| json | `{"b":[1,{}],"a":null}` | Pretty | 0 | `{\n  "b": [\n    1,\n    {}\n  ],\n  "a": null\n}` |
| json | `{"a":1,}` | Pretty | 0 | `.None` |
| b64 | `YQ==` | Decode | 0 | `a` |
| b64 | ` aGVs\r\nbG8=\n` | Decode | 0 | `hello` |
| b64 | `??` | Decode | 0 | `.None` |
| urlencode | `x& y` | Encode | 0 | `x%26%20y` |
| color | `255,0,9` | | 0 | `#FF0009 · rgb(255, 0, 9)` |
| units | `1` | TB | 0 | `1000000000000 B\n1000000000 KB\n1000000 MB\n1000 GB\n1 TB` |
| units | `-1` | MB | 0 | `.None` |
| percent | `300` | | 1 | `1 % → 3\nDiscounted → 297\nIncreased → 303` |

  Separate tests:
  - `show_f64(0.0000015) == "0.0000015"`, `show_f64(1000000000000.0) == "1000000000000"`, `show_f64(0.09000000000000001) == "0.09000000000000001"`
  - `contrast(white, Rgb{118,118,118})` is between 4.54 and 4.55, and its grade is `AA`
  - `grade(7.0, true) == "AAA"`, `grade(3.0, true) == "AA · large text"`, `grade(2.9, true) == "Low contrast"`
  - `shades(c).len() == 11`, and item 5 is `c`
  - `gradient_css(90, Rgb{133,188,255}, Rgb{12,12,16}) == "linear-gradient(90deg, #85BCFF, #0C0C10)"`
- [ ] **Step 2:** Run `tools\b.cmd blood test core`. Expected: refused, `transform` is not bound.
- [ ] **Step 3:** Write `gen_case.py`. It emits a sorted `const` table of every code point whose Python `str.upper()` or `str.lower()` differs from itself, including one-to-many mappings (`ß` to `SS`). Commit the generated file. Blood 0.0.23's `std` has no Unicode case conversion.
- [ ] **Step 4:** Implement the interfaces, following `ref:src/tools.rs:2-140` and `:140-269`. `show_f64` prints the shortest exact decimal and never an exponent. JSON formatting validates with `std.json`, then only moves whitespace, so long numbers and key order survive. URL encoding leaves `-.~_!()*'`, letters and digits alone.
- [ ] **Step 5:** Run the tests. Expected: all pass. Commit `feat(core): add the pure text tools`.

### Task 3: Time, random, clocks and symbols

**Files:** Create `core/live.blood`, `core/clock.blood`, `core/symbols.blood`; Test `core/live_tests.blood`, `core/clock_tests.blood`, `core/symbols_tests.blood`

**Interfaces:**
- Consumes: `transform`, `upper`, `lower` from Task 2.
- Produces:
  - `pub fn transform_live(id: str, input: str, mode: str, n: f64, en: bool) -> Option<str> needs { std.sys.Random, std.sys.Clock }`, which handles `password uuid epoch draw` and passes other ids to `transform`
  - `pub struct Clock { pub since_ns: Option<u64>, pub elapsed_ns: u64, pub laps: Vec<str>, pub minutes: u64 = 5 }` with `Clock.start(mut c, now_ns: u64)`, `Clock.pause(mut c, now_ns: u64)`, `Clock.reset(mut c)`, `Clock.lap(mut c, now_ns: u64)`, `Clock.elapsed(c, now_ns: u64) -> u64`, `Clock.left(c, now_ns: u64) -> u64`
  - `pub struct SymbolGroup { pub en: str, pub cs: str, pub symbols: Vec<str> }`, `pub fn symbol_groups() -> Vec<SymbolGroup>`, `pub fn find_symbols(query: str, group: u64) -> Vec<str>` where group 0 means all

- [ ] **Step 1:** Write failing tests:
  - A password of length 18 has 18 characters and none of `l I O 0 1`. Mode `ABC123` has only letters and digits.
  - `uuid` with n = 3 gives 3 different lines of 36 characters, each with `4` at index 14.
  - `epoch` of `0` contains `1970`, of `1700000000` contains `1700000000 s`, and of `1700000000000` gives the same text. ` 1700000000\n` equals the trimmed form. `x` gives `.None`.
  - `draw` with n = 2 from `a\nb\nc` returns 2 different input lines.
  - Clock: start at 0, pause at 5 s, start at 60 s gives `elapsed(62 s) == 7 s`. `left` never goes below 0.
  - Symbols: `find_symbols("", 0)` has over 200 entries with no duplicates. `"Math"` and `"matem"` include `+` but not `€`. `"€"` returns exactly `["€"]`.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement from `ref:src/tools.rs:203-265`, `:598-766` and `ref:src/symbols.rs`. Pick random characters by rejection sampling, not `%`. A `draw` is a Fisher-Yates shuffle.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(core): add clocks, random tools and symbols`.

### Task 4: Catalogue and settings

**Files:** Create `core/catalog.blood`, `core/prefs.blood`; Test `core/catalog_tests.blood`, `core/prefs_tests.blood`

**Interfaces:**
- Consumes: `lower` from Task 2.
- Produces:
  - `pub struct Tool { pub id: str, pub title: str, pub sub: str, pub kind: str, pub tags: str, pub group: str, pub category: str, pub label: str, pub opt: str, pub options: Vec<Choice>, pub number: Option<Range>, pub hint: str, pub action: str, pub placeholder: str, pub formats: str }`, `pub struct Choice { pub value: str, pub label: str }`, `@derive(Copy) pub struct Range { pub min: f64, pub max: f64, pub step: f64 }`. `kind` is JSON `type`; missing text fields are `""`.
  - `pub fn load_catalog(json: str) -> Vec<Tool> fails { std.json.Bad }`, which drops disabled entries
  - `pub fn matches(t: Tool, query: str) -> bool`, `@derive(Copy, Eq) pub enum Order { Default, Favorites, Used, Name }`, `pub fn ordered(tools: Vec<Tool>, prefs: Prefs, grouped: bool) -> Vec<u64>` (`grouped` is false on Favorites and while searching)
  - `pub const PORTED: [str; 39]` and `pub fn is_ported(id: str) -> bool`
  - `pub struct Prefs { pub en: bool = false, pub compact: bool = true, pub free_size: bool = true, pub pinned: bool = false, pub reveal_result: bool = false, pub favs: Vec<str> = [], pub options: Map<str, str>, pub folder: str = "", pub size: (f32, f32) = (980.0, 660.0), pub compact_size: (f32, f32) = (476.0, 300.0), pub look: Look, priv raw: std.json.Value }`, `pub struct Look { pub order: Order = .Default, pub start: str = "tools", pub motion: u64 = 100, pub hidden: Vec<str> = [], pub uses: Map<str, u64> }`
  - `pub fn load_prefs(dir: str, old_dir: str) -> Prefs needs { std.sys.Fs }`, `pub fn save_prefs(dir: str, p: Prefs) needs { std.sys.Fs } fails { std.sys.IoError }`

- [ ] **Step 1:** Write failing catalogue tests against the real assets (`test_caps: [.Fs]` in `core/package.blood`):
  - Both files load 103 tools with the same ids in the same order.
  - The `PORTED` ids are all in the catalogue: `count case lines json b64 urlencode password uuid color epoch units percent draw watch countdown contrast shades gradient symbols speed fps vsize turn vcrop repeat mp4 normalize denoise mono tempo bass fade silence volume extract frame gif mute compress`.
  - In the Czech file, `matches(tool, "zmensit")` and `matches(tool, "zmenšit")` agree for every tool. A query with an extra unmatched word matches nothing.
  - `resize` has `opt == "1080"` and `number` 16 to 16384.
  - With `.Favorites` and `favs: ["uuid"]`, `ordered` puts `uuid` first. `.Name` sorts by folded title.
- [ ] **Step 2:** Write failing settings tests under `provide { std.sys.MemFs }`:
  - With no file, defaults come back.
  - Saving and loading keeps favourites, options and sizes.
  - **Unknown fields survive:** load a file containing `"display":{"gamma":1.2}`, save, and the saved JSON still has it.
  - **A damaged file is kept:** with `{"en":tr` in `preferences.json`, defaults come back and `preferences.damaged.json` holds the original bytes.
  - With only `old_dir/preferences.json` present, its values load and `old_dir` is unchanged after a save.
- [ ] **Step 3:** Run them. Expected: refused.
- [ ] **Step 4:** Implement. JSON names follow the reference serde names in `ref:src/main.rs:326-420` and `ref:src/look.rs:19-60`. Folding and matching: `ref:src/layout.rs:274-305`, with the query folded too. Order buckets: `ref:src/layout.rs:1216-1250`. Save to `preferences.new`, then rename to `preferences.json`.
- [ ] **Step 5:** Run the tests. Expected: all pass. Commit `feat(core): add the tool catalogue and settings`.

### Task 5: ffmpeg arguments

**Files:** Create `engine/package.blood`, `engine/error.blood`, `engine/argv.blood`; Modify `workspace.blood` (add `engine`); Test `engine/argv_tests.blood`

**Interfaces:**
- Produces, in `traylit.engine`:
  - `@derive(Eq) pub enum Error { MissingFile, InvalidOption, InvalidFormat, InvalidVolume, InvalidFrameTime, PastEnd, MissingTrack, CantStart { name: str }, Cancelled, EmptyResult, TooManyNames, UnknownTool, Tool { line: str }, Io { detail: str } }`
  - `pub fn message(e: Error, en: bool) -> str`
  - `@derive(Eq) pub struct Job { pub kind: str, pub source: str, pub option: str }`
  - `pub fn output_name(kind: str, option: str, stem: str) -> str fails { Error }`
  - `pub fn ffmpeg_args(job: Job, out: str) -> Vec<str> fails { Error }`

- [ ] **Step 1:** Write failing tests:
  - Every argument list starts with `-hide_banner -nostdin -v error -n -protocol_whitelist file,pipe` and ends with the output path.
  - Exact filter strings:

| kind, option | must contain |
|---|---|
| speed, double | `-af atempo=2` and `setpts=(PTS-STARTPTS)/2,pad=ceil(iw/2)*2:ceil(ih/2)*2` |
| vcrop, tall | `crop='min(iw,ih*9/16)':'min(ih,iw*16/9)'` |
| turn, half | `hflip,vflip` |
| repeat, 3 | `-stream_loop 2` before `-i` |
| normalize, 16 | `loudnorm=I=-16:TP=-1.5:LRA=11` |
| bass, 3 | `bass=g=3:f=100,alimiter=limit=0.96:level=false:latency=true` |
| volume, 150 | `volume=1.50,alimiter=limit=0.97:level=false:latency=true` |
| frame, 0.5 | `-ss 0.500` before `-i` |
| gif, 5 | `-t 5` and `fps=12,scale=min(640\,iw):-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse` |
| compress, 28 | `-crf 28` and `-b:a 128k` |
| extract, flac | `-c:a flac` |

  - These fail: `fps 25` and `turn up` with `InvalidOption`, `volume 0` and `volume 401` with `InvalidVolume`, `frame -1` and `frame 90000` with `InvalidFrameTime`, `extract ogg` with `InvalidFormat`, `nope` with `UnknownTool`.
  - Names: `frame` gives `s - snimek.png`, `volume` `s - hlasitost.mp3`, `gif` `s - animace.gif`, `mute` `s - bez zvuku.mp4`, `compress` `s - mensi.mp4`, `extract flac` `s - zvuk.flac`, `speed` `s - speed.mp4`, `bass` `s - bass.mp3`.
  - `message(.Cancelled, true) == "Cancelled"` and `message(.Cancelled, false) == "Zrušeno"`.
- [ ] **Step 2:** Run `tools\b.cmd blood test engine`. Expected: refused.
- [ ] **Step 3:** Implement from `ref:src/extras.rs:27-154` and `ref:src/engine.rs:718-835`. Message texts come from the table at `ref:src/engine.rs:837`.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(engine): build ffmpeg arguments for 20 tools`.

### Task 6: Publishing results

**Files:** Create `engine/publish.blood`; Test `engine/publish_tests.blood`

**Interfaces:**
- Consumes: `Error` from Task 5.
- Produces: `pub fn subfolder(name: str) -> str`, `pub fn publish(file: str, folder: str) -> str needs { std.sys.Fs } fails { Error }`

- [ ] **Step 1:** Write failing tests using a real temporary folder (`std.r#test.TempDir`):
  - Publishing `a.mp3` twice gives `a.mp3` then `a (2).mp3`, and the first file's bytes are unchanged.
  - Publishing into a folder that does not exist creates it.
  - Publishing where the folder path is actually a file fails with `Io`, and the source file still exists.
  - `subfolder`: `x.mp4` Videos, `x.mp3` Audio, `x.png` Images, `x.gif` Videos, `x.pdf` Documents, `Traylit Clip 1.mp4` and `QUANT Clip 1.mp4` Clips, `Traylit Voice 1.wav` and `QUANT Voice 1.wav` Voice.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement from `ref:src/engine.rs:996-1047` and `:1278-1296`: try a hard link first, then a copy to a hidden `.traylit-*` name followed by a rename that refuses to replace.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(engine): publish results without overwriting`.

### Task 7: Job runner

**Files:** Create `engine/run.blood`, `engine/job.blood`; Test `engine/job_tests.blood`

**Interfaces:**
- Consumes: `ffmpeg_args`, `output_name`, `publish`, `subfolder`, `Job`, `Error`.
- Produces:
  - `pub type Cancel = std.sync.Shared<std.sync.Atomic<u64>>`, where 0 means run and anything else means stop. If 0.0.23 refuses the alias, spell the type out everywhere.
  - `pub fn find_tool(dir: str, name: str) -> str needs { std.sys.Fs }`: `dir\name` if it exists, else `name`
  - `pub fn process(job: Job, output: str, tools_dir: str, cancel: Cancel) -> str needs { std.sys.Fs, std.sys.Process } fails { Error }`, returning the published path

- [ ] **Step 1:** Write failing tests. A helper makes a 2 s 320x240 test clip with ffmpeg's `testsrc2` and `sine` sources, as in `ref:src/lib.rs:287-303`:
  - **Accents and `&`:** a source named `příliš dlouhý název & mezery.mp4` through `volume 150` produces `Audio\příliš dlouhý název & mezery - hlasitost.mp3`.
  - All 20 kinds with their default option produce a non-empty file. ffprobe durations are within 0.25 s of: repeat 2 = 4.0, speed double = 1.0, tempo fast = 1.33, others 2.0. `turn right` is 240 wide, `vsize 480` is 480 high, `vcrop square` is square. Split this into three `test` blocks so they run in parallel.
  - `frame 60` on the 2 s clip fails with `PastEnd`. `normalize` on a video with no audio track (the `mute` result) fails with `MissingTrack`.
  - **Cancel:** set the flag 300 ms into a long job. It fails with `Cancelled` within 2 s, no `.traylit-*` folder remains in the output, and the child process id is no longer running.
  - **Missing ffmpeg:** with an unknown program name it fails with `CantStart`, and the output folder has no leftovers.
  - A relative path or missing source fails with `MissingFile`.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement from `ref:src/engine.rs:923-992` and `:1126-1265`. Work inside `<output>\.traylit-<random>` and remove it on every exit path. Poll the child every 50 ms. Send stderr to a file in that folder and turn it into `MissingTrack` or `Tool { line }` (first `ERROR` line, else first line, at most 350 characters). Limit the stem to 80 characters without splitting one.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(engine): run cancellable ffmpeg jobs`.

### Task 8: Windows shim

**Files:** Create `host/package.blood`, `host/native/host.cpp`, `host/host.blood`, `host/probe.blood`; Modify `workspace.blood`; Test `host/host_tests.blood`

**Interfaces:**
- Produces, in `traylit.host`:
  - `@derive(Eq) pub enum Event { Tray { action: str }, Hotkey { id: u32 }, Drop { paths: Vec<str> }, RightClick { x: f32, y: f32 }, ShowRequested }`, with coordinates in logical points inside the main window
  - `pub fn decode(line: str) -> Option<Event>`
  - `pub fn first_instance() -> bool`: false means another copy is running and has been asked to show itself
  - `pub fn start(tip: str) -> bool` (true when the tray icon is up), `pub fn has_tray() -> bool`, `pub fn stop()`, `pub fn adopt(title: str) -> bool`, `pub fn next_event() -> Option<Event>`
  - `pub fn tray_menu(items: Vec<(str, str)>)` (action, label), `pub fn hotkey(id: u32, mods: u32, vk: u32) -> bool`
  - `pub fn show_window(on: bool)`, `pub fn known_folder(kind: Folder) -> Option<str>` with `@derive(Copy, Eq) pub enum Folder { Downloads, AppData }`

  All except `decode` need the `HostSys` extern service, which `main` provides.

- [ ] **Step 1:** Write failing tests for `decode`. The wire format is `kind\tid\tx\ty\ttext` in UTF-8, with dropped paths joined by `\n`:
  - `drop\t0\t0\t0\tC:\\a b.mp4\nC:\\č.png` gives two paths.
  - `right\t0\t30.5\t42\t` gives `RightClick { x: 30.5, y: 42.0 }`.
  - An unknown kind and a line with missing fields both give `.None`.
- [ ] **Step 2:** Run `tools\b.cmd blood test host`. Expected: refused.
- [ ] **Step 3:** Implement `host.cpp` as a flat `extern "C"` API with the prefix `traylit_host_`:
  - One thread owns a hidden **top-level** window (not message-only, so it receives `TaskbarCreated` and re-adds the tray icon after Explorer restarts). It owns the tray icon, its popup menu and `RegisterHotKey`. Left-click on the tray sends `ShowRequested`. Other threads reach it with `SendMessageW`.
  - `adopt` finds the window by title on the calling thread, subclasses it with `SetWindowSubclass` for `WM_DROPFILES` and `WM_RBUTTONUP`, calls `DragAcceptFiles` and sets the icon. It returns false until the window exists.
  - `first_instance` uses the mutex `Local\Traylit`. A second copy finds the first copy's hidden window by class name and posts it a registered message.
  - Events go through one mutex-protected queue. `traylit_host_next(uint8_t* out, size_t cap)` returns the byte count, 0 if empty. If the event is larger than `cap`, it returns the needed size and keeps the event.
  - No C++ exception may cross into Blood.
  - Package flags: `c_flags: ["-std=c++20", "-DUNICODE", "-D_UNICODE", "-DNOMINMAX"]`, `libs: ["user32", "shell32", "ole32", "comctl32", "gdi32"]`, `symbols: ["traylit_host_*"]`.
- [ ] **Step 4:** Write `host/probe.blood`, a small program with its own window that posts itself a right-click and a file drop, registers Ctrl+Alt+Shift+F11, prints one line and exits. Expected output: `tray=true hotkey=true drop=1 right=1`.
- [ ] **Step 5:** **Opening twice:** while the probe runs with `--hold`, start a second probe. Expected: the second prints `already running` and exits 0, and the first prints `show=1`.
- [ ] **Step 6:** Run tests and probe. Commit `feat(host): add tray, hotkeys, drops and single instance`.

### Task 9: App state and shell

**Files:** Create `app/package.blood`, `app/theme.blood`, `app/state.blood`, `app/update.blood`, `app/draw_shell.blood`, `app/draw_home.blood`; Modify `workspace.blood`; Test `app/shell_tests.blood`

**Interfaces:**
- Consumes: catalogue and settings (Task 4), `Job` and `Error` (Task 5), `Event` (Task 8).
- Produces, in `traylit.app`:
  - `@derive(Copy, Eq) pub enum Page { Tools, Favorites, Tool, Settings }`
  - `pub struct State { pub prefs: traylit.core.Prefs, pub tools: Vec<traylit.core.Tool>, pub page: Page, pub tool: u64, pub search: str, pub category: u64, pub group: u64, pub form: Form, pub busy: bool, pub notice: Option<Notice>, pub visible: bool, pub menu: Option<Menu>, pub now_ns: u64 }`
  - `pub struct Form { pub input: str, pub output: str, pub mode: str, pub n: f64, pub files: Vec<str>, pub clock: traylit.core.Clock, pub colors: (traylit.core.Rgb, traylit.core.Rgb), pub angle: u32, pub symbol_group: u64 }`, `pub struct Notice { pub text: str, pub bad: bool }`, `pub struct Menu { pub x: f32, pub y: f32, pub tool: u64 }`
  - `pub enum Msg`, covering `Go(Page)`, `Open(u64)`, `Search(str)`, `Category(u64)`, `Group(u64)`, `Star(u64)`, `Hide(u64)`, `ToggleLanguage`, `ToggleSize`, `Back`, `Host(traylit.host.Event)`, `Tick`, `CloseWindow`, `Quit`, `DismissNotice`. Later tasks add variants.
  - `@derive(Eq) pub enum Ask { StartJob(traylit.engine.Job), CancelJob, Copy(str), PickFiles, Reveal(str), SavePrefs, ShowWindow(bool), Quit }`
  - `pub fn update(mut s: State, move msg: Msg) -> Vec<Ask>`, pure: every side effect is an `Ask`
  - `pub fn draw(s: State, mut v: ui.View<Msg>)`

- [ ] **Step 1:** Write failing tests with `ui.Scene`, `ui.FakeShell` and `ui.OutlineText`:
  - The home page shows a card for every tool in the chosen category. "All" shows 103.
  - Searching `json` and pressing Enter opens `json`.
  - Starring `uuid` lists it on the Favorites page and asks for `SavePrefs`.
  - A right-click event over a card opens a menu with "Hide tool". Hiding removes the card from Tools, but search still finds it.
  - A tool outside `PORTED` opens a page with `Coming in a later version` / `Přijde v některé z dalších verzí`.
  - Esc goes back to Tools. A second Esc asks for `ShowWindow(false)`. Ctrl+K focuses search. Ctrl+M switches size.
  - `CloseWindow` asks for `ShowWindow(false)`, not `Quit`.
  - At widths 476, 579, 580, 980 and 1600, `ui.lint_layout` reports nothing. Below 580 there is one column, still with descriptions.
- [ ] **Step 2:** Run `tools\b.cmd blood test app`. Expected: refused.
- [ ] **Step 3:** Implement. Dependencies: `ui` (with `allow_ffi: true` and `allow_callbacks: ["blood_ui_live_relayout_cb"]`), `ui.app`, `traylit.core`, `traylit.engine`, `traylit.host`. Colours in sRGB: background `11,11,14`, panel `19,19,22`, field `25,25,29`, line `40,40,46`, text `247,247,250`, muted `182,182,191`, accent `96,229,160`, red `255,116,126`, sidebar `16,16,19`. Fonts: Segoe UI, body 14 (13 compact), small 12. Radii: widgets 8, cards 13 (7 compact). Sidebar 129 pt compact, else 19.3 % of the width clamped to 140 to 189. Cards at least 302 pt wide, 1 to 4 columns. Layout reference: `ref:src/layout.rs:506-1500`.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(app): add the shell, home page and search`.

### Task 13: Tool icons

*Runs between Tasks 9 and 10. Added during execution: the first version of this plan missed the icons.*

**Files:** Create `app/icons.blood`, `assets/icons.json` (copied unchanged from `ref:ui/icons.json`); Modify `workspace.blood` or `app/package.blood` for the `svg` package; Test `app/icons_tests.blood`

**Interfaces:**
- Consumes: `State.icons: Map<str, ui.ImageId>` from Task 9, empty by default.
- Produces: `pub struct IconWish { pub key: str, pub name: str, pub color: traylit.core.Rgb }`, `pub fn icon_wishes(tools: Vec<traylit.core.Tool>) -> Vec<IconWish>` (every icon the app draws, in every colour it needs), `pub struct IconBitmap { pub key: str, pub side: u32, pub rgba: Vec<u8> }`, `pub fn load_icons(json: str, side: u32, wishes: Vec<IconWish>) -> Vec<IconBitmap>`, which skips an icon it cannot draw, and `pub fn load_mark(png: [u8], side: u32) -> Option<IconBitmap>` for the brand mark. `main` (Task 12) uploads them and fills `State.icons`.

- [ ] **Step 1:** Write failing tests: every ported tool and every shell button has an icon with at least one visible pixel; a broken entry is skipped and the others still load; `side: 48` gives 48x48x4 bytes; visible pixels have the requested colour.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement with Blood's `svg` package. How the original wraps a path into an SVG: search `icons` in `ref:src/layout.rs` and `ref:src/main.rs`.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(app): draw the tool icons`.

### Task 15: Multi-line text area

*Runs before Task 10. Added during execution: Blood 0.0.23's `v.editor` accepts no typing on the Windows desktop, its text cannot be read back, and read-only text cannot be selected. Seven tools need this.*

**Files:** Create `app/area.blood` (pure editing), `app/draw_area.blood` (layout, drawing, events); Modify `app/state.blood`, `app/update.blood`; Test `app/area_tests.blood`

**Interfaces:**
- Produces, in `traylit.app`:
  - `@derive(Copy, Eq) pub enum AreaId { Input, Output }`
  - `pub struct TextArea`, cloneable, with `pub fn TextArea.new(text: str) -> TextArea`, `pub fn TextArea.set(mut a: TextArea, text: str)`, `pub fn TextArea.text(a: TextArea) -> view str`, `pub fn TextArea.selected(a: TextArea) -> str`
  - `pub enum AreaEdit`: insert, delete and move by character, word, line, page and document, each move with or without selecting, select all, select word, place and extend at a byte offset, undo, redo, cut, copy, paste
  - `pub fn TextArea.apply(mut a: TextArea, move edit: AreaEdit, read_only: bool) -> AreaResult`, pure, with `pub enum AreaResult { Nothing, Moved, Changed, Copy(str), CutCopy(str), Paste }`
  - `pub fn text_area(mut v: ui.View<Msg>, id: AreaId, label: str, a: TextArea, hint: str, read_only: bool, height: f32, compact: bool)`
  - `Msg` variants `Area(AreaId, AreaEdit)` and `Pasted(AreaId, str)`; `Ask` variant `Paste(AreaId)`; copying uses `Ask.Copy(str)`

- [ ] **Step 1:** Write failing tests for `apply`: every edit on empty text, ASCII, accents, emoji with joiners, CRLF pastes (stored as `\n`), and at both ends; typing over a selection; undo groups typed letters into one step and stops at 100 steps; a read-only area allows moving, selecting and copying only. A seeded property test applies random edits and checks that offsets stay on character boundaries and that undoing everything restores the first text.
- [ ] **Step 2:** Write failing tests through `ui.Scene`: click places the caret, drag and Shift+click select, double-click selects a word, keys edit, Tab leaves the field, the wheel scrolls, the caret stays visible while typing, and the area has an accessible name and value.
- [ ] **Step 3:** Run them. Expected: refused.
- [ ] **Step 4:** Implement. Long lines wrap. Only visible lines are laid out and drawn, so typing at the end of 1 MB of text keeps a frame under about 16 ms in a release build.
- [ ] **Step 5:** Run the tests. Expected: all pass. Commit `feat(app): add a multi-line text area`.

### Task 10: Text, clock, colour and symbol pages

**Files:** Create `app/draw_text.blood`, `app/draw_color.blood`; Modify `app/state.blood`, `app/update.blood`; Test `app/text_page_tests.blood`

**Interfaces:**
- Consumes: `transform_live`, `Clock`, colour functions, `find_symbols`, `State`, `Msg`, `Ask`.
- Produces: `Msg` variants `Input(str)`, `Mode(str)`, `Number(f64)`, `Run`, `CopyOutput`, `ClockStart`, `ClockPause`, `ClockReset`, `ClockLap`, `ClockMinutes(u64)`, `PickColor(u8, traylit.core.Rgb)`, `Angle(u32)`, `SymbolGroup(u64)`, `CopySymbol(str)`; `Ask` variant `RunText`. `main` answers `RunText` by calling `transform_live` and sending the new `Msg.TextDone(Option<str>)`.

- [ ] **Step 1:** Write failing tests:
  - Each of the 13 text tools opens with the mode, number range and default from `ref:src/tools.rs:358-597`. Password: 8 to 256, default 20. UUID: 1 to 100, default 1.
  - `TextDone(.None)` shows the red message from `ref:src/tools.rs:358-597` and keeps the input.
  - Changing the tool clears the form. The last chosen mode per tool comes back from `prefs.options`.
  - Countdown: after start, a `Tick` past the end stops at `00:00` and shows one notice, not one per tick.
  - Contrast shows `4.54 : 1   ·   AA` for white on `#767676`. Clicking a shade or symbol asks for `Copy`.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement. Multi-line input and output use `text_area` from Task 15; single-line inputs use `v.field`. The colour picker is a hue, saturation and value set of sliders plus a hex field.
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(app): add text, clock, colour and symbol pages`.

### Task 14: Pickers, reveal and clipboard in the shim

*Runs between Tasks 10 and 11. Added during execution: `ui.desktop` 0.0.23 does not compile on this PC.*

**Files:** Modify `host/host.blood`, `host/native/host.cpp`, `host/host_tests.blood`, `probe/main.blood`; Create `host/native/shell.cpp` if `host.cpp` would pass about 700 lines

**Interfaces:**
- Produces, in `traylit.host`:
  - `Event` variants `Picked { paths: Vec<str> }` (empty when cancelled) and `FolderPicked { path: str }` (empty when cancelled); wire kinds `picked` and `folder`
  - `pub fn pick_files(title: str, extensions: Vec<str>, many: bool, all_files: str) -> bool`, `pub fn pick_folder(title: str, start: str) -> bool`: true when the dialog opens, false when one is already open. The answer arrives through `next_event`
  - `pub fn reveal(path: str) -> bool` (selects the file in Explorer), `pub fn open_folder(path: str) -> bool`
  - `pub fn copy_text(text: str) -> bool`
- [ ] **Step 1:** Write failing `decode` tests for both kinds, including cancelled ones, and a `copy_text` round trip in the probe that restores the previous clipboard text.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement with `IFileOpenDialog` on its own STA thread, owned by the main window, so the UI keeps drawing. `stop` closes an open dialog. `reveal` uses `SHOpenFolderAndSelectItems` and never runs the file; `open_folder` refuses anything that is not a folder.
- [ ] **Step 4:** On `WM_RBUTTONUP`, pass a `WM_MOUSEMOVE` with the same position to the window before queueing the event, so the UI's hover is current after a wheel scroll.
- [ ] **Step 5:** Run tests and probe. Expected: all pass. Commit `feat(host): add pickers, reveal and clipboard`.

### Task 11: File job page and settings

**Files:** Create `app/draw_job.blood`, `app/draw_settings.blood`; Modify `app/state.blood`, `app/update.blood`; Test `app/job_page_tests.blood`

**Interfaces:**
- Consumes: `Job`, `Error`, `message`, `State`, `Msg`, `Ask`.
- Produces: `Msg` variants `Pick`, `Picked(Vec<str>)`, `SetOption(str)`, `Start`, `Cancel`, `JobDone(str)`, `JobFailed(traylit.engine.Error)`, `Reveal`, `PickFolder`, `FolderPicked(str)`, `SetOrder(traylit.core.Order)`, `SetReveal(bool)`, `SetPinned(bool)`; `Ask` variant `PickFolder`.

- [ ] **Step 1:** Write failing tests:
  - Dropping a file on `volume` selects it. Dropping two on a single-file tool keeps the first and says so.
  - Start asks for exactly one `StartJob` with the catalogue default option. **A second Start while busy asks for nothing.**
  - While busy the button is Cancel. `Cancel` asks for `CancelJob` and stays busy until `JobFailed(.Cancelled)`.
  - `JobFailed(.CantStart { name: "ffmpeg.exe" })` shows `Can't start ffmpeg.exe` in red, and Start works again.
  - `JobDone(path)` shows the file name with a Reveal button, and asks for `Reveal` if `prefs.reveal_result` is on.
  - Settings: changing language redraws titles from the other catalogue. Each change asks for `SavePrefs` once.
- [ ] **Step 2:** Run them. Expected: refused.
- [ ] **Step 3:** Implement from `ref:src/tools.rs:1412-1790`. The settings page has language, output folder, reveal results, always on top, tool order and hidden tools (with Show again).
- [ ] **Step 4:** Run the tests. Expected: all pass. Commit `feat(app): add the file job page and settings`.

### Task 12: Main program and acceptance

**Files:** Create `app/main.blood`, `tools/build.cmd`; Modify `README.md`

**Interfaces:**
- Consumes: everything above.
- Produces: `out\Traylit.exe` with `assets\` beside it.

- [ ] **Step 1:** Write `main.blood`:
  - Provide `ui.WindowHost`, `traylit.host.HostSys`, `std.sys.Host` and `std.tasks.PoolTasks`.
  - If `first_instance()` is false, exit 0.
  - `worker(jobs, results, cancel)` is its own function that loops on `jobs.recv()` until the channel closes.
  - Use `ui.app.Runner` with `QuitPolicy.Explicit`, one window titled `Traylit`, `on_close` sending `CloseWindow`, and `every("poll", 50 ms)`. The poll drains `next_event()` and `results`, and sends `Tick` only while a clock runs.
  - Tray items: Open, Switch size, Output, Quit, with the Czech labels from `ref:src/main.rs:224-260`. Hotkey id 3 is Ctrl+Alt+F11 and shows the window.
  - On quit: set the cancel flag, close `jobs`, `join_ok()` the worker, `stop()` the host, save settings.
  - Default output folder: `Downloads\Traylit`.
- [ ] **Step 2:** `tools/build.cmd` builds with `-Wl,/SUBSYSTEM:WINDOWS` in the app package's Windows `ld_flags`, writes `out\Traylit.exe` and copies `assets\*.json` and `mark.png`. A `tools\` folder beside the exe is used if present; otherwise ffmpeg comes from `PATH`.
- [ ] **Step 3:** Run all tests: `tools\b.cmd blood test core`, `engine`, `host` and `app` as four commands at the same time. Expected: `failed=0` in each.
- [ ] **Step 4:** Save `Traylit.exe --headless-render out\home.png --frames 2` and compare it with `ref:docs/menu.png`. Fix clipped text and wrong colours. Exact pixels are not a goal.
- [ ] **Step 5:** Check by hand in the real window, and record each result in the commit message:
  - closing hides to the tray, and tray Open brings the window back;
  - the tray icon returns after Explorer restarts (ask the user before restarting Explorer);
  - a real MP4 through Audio volume and Video to GIF;
  - quitting from the tray during a Compress leaves no `ffmpeg.exe` and no `.traylit-*` folder;
  - a second launch shows the first window;
  - Czech and English, and both window sizes.
- [ ] **Step 6:** Update `README.md` with the 39 working tools. Commit `feat(app): first working Traylit`.
