# Traylit plan 2: images, documents and the library

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, in the main session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 21 more tools work (39 → 60 of 103), and a Library page shows, finds and manages everything Traylit has made.

**Architecture:** Two new Blood packages: `traylit.pictures` (pure image work and QR codes) and `traylit.vision` (a C++ shim for PDF pages, text reading and AI models, without a window). Work that opens untrusted files or loads a model runs in a child process, `Traylit.exe --work`, so a crash or a cancel ends only that child. The app gets a second worker, the loader, for photos, thumbnails and folder lists.

**Tech Stack:** as plan 1, plus Blood's `image` and `audio` packages, WinRT (`Windows.Data.Pdf`, `Windows.Media.Ocr`), and ONNX Runtime from Windows.

**Spec:** the original source at commit `4d9a823c`, in `.reference/quant` (`ref:` below), the [roadmap](2026-12-25-traylit-roadmap.md) and the [plan 1 decisions](2026-12-26-traylit-1-decisions.md).

## To decide in the review

1. **Three downloads.** Building needs the U-2-Net model (4.6 MB, from the `rembg` project on GitHub) and one ONNX Runtime header (0.2 MB, from Microsoft on GitHub). The app itself downloads the Spleeter models (49 MB) the first time Voice Split runs, as QUANT does. All are checked against fixed SHA-256 values.
2. **No video player yet.** The library shows pictures inside the app and opens videos and sounds in your usual player. QUANT's built-in player with trimming comes in plan 5, with recording, where it is needed anyway.
3. **LibreOffice and Ghostscript are not on this PC.** "Word to PDF" and "Make the PDF smaller" need them. Without them only their messages and commands can be tested. Everything else in Documents & PDF needs no extra program.
4. **A small gap from plan 1 is closed here:** QUANT's Video frame tool previews the frame while you choose the time. Task 14 adds that.

## Global Constraints

- Everything in plan 1's Global Constraints still holds, except "no network access": Task 10 may download the Spleeter archive, over HTTPS, with Windows' own `curl.exe`, and nothing else.
- Blood stays at `0.0.23`.
- Every user-visible string exists in English and Czech, copied from the reference where it has one.
- Originals are never changed. A result never replaces a file.
- Nothing is deleted for good: the library only moves files to the Recycle Bin, and only files inside the output folder whose size and time still match the list.
- A tool is added to `PORTED` in the task that makes it work, so its "Soon" goes at that moment.
- Results have English names in the English app and QUANT's Czech names in the Czech one (see Task 4).
- Each task ends with `blood check`, `blood lint` and all test packages passing, then a commit.

## Facts from the spikes (this PC, 26 December 2026)

| Question | Result |
|---|---|
| Blood's `image`, 4000 × 3000 JPEG | Decode 40 ms, Lanczos to 1440 × 1080 30 ms, full PNG 75 ms |
| Formats `image` reads | PNG, JPEG, GIF (first frame), WebP, BMP. It writes PNG, JPEG, WebP, BMP |
| EXIF orientation | Not applied by `image`. Task 1 reads it |
| `image` blur, contrast, hue | None. Task 2 writes them |
| PDF page to a 2400 px picture through WinRT, from C++ built with our `b.cmd` | 0.1 to 0.3 s a page |
| Reading a page's text with Windows OCR | Works, 0.1 to 0.2 s a page |
| A damaged PDF | A catchable error |
| `System32\onnxruntime.dll` | Loads, version 1.17.1, API up to 17. Models themselves not run yet |
| FFT for Voice Split | `audio` has `fft_radix2_inplace` and its inverse |
| Default pixel limit of `image` | 32 megapixels. `Caps.max_pixels` raises it |

## Review Focus

1. **A phone photo saved sideways with an EXIF turn:** every image tool and the Color Finder show and save it upright. Task 1.
2. **A picture with see-through parts:** JPG results get a white background, and blur draws no dark or coloured fringe. Tasks 2 and 6.
3. **One bad file in a batch of many:** the others are still made, and the message names the bad one. Task 5.
4. **A library file changed or removed by another program between listing and a click:** nothing is trashed or renamed, and the list says to refresh. Task 12.
5. **A huge or broken picture:** the child process may fail, the app stays open and says so. Task 4.

## Files

| Path | Responsibility |
|---|---|
| `pictures/read.blood` | Open a picture, limits, EXIF orientation |
| `pictures/filters.blood` | Crop, turn, resize, border, avatar, pixelate, colours, blur, sharpen |
| `pictures/save.blood` | PNG, JPEG on white, WebP |
| `pictures/qr.blood` | QR code maker |
| `pictures/look.blood` | Main colours, and the zoomed view of the Color Finder |
| `vision/vision.blood`, `vision/native/pdf.cpp`, `onnx.cpp`, `hash.cpp` | WinRT PDF and OCR, ONNX sessions, SHA-256 |
| `engine/work.blood` | What the child process does, and its error codes |
| `engine/mega.blood`, `paper.blood`, `video.blood`, `split.blood`, `cutout.blood` | One file for each larger tool |
| `engine/library.blood` | List, kinds, export, rename rules |
| `app/loader.blood` | The second worker: photos, thumbnails, lists |
| `app/draw_photo.blood`, `update_photo.blood` | Color Finder, Photo palette, Image info |
| `app/draw_library.blood`, `update_library.blood` | The Library page |

---

### Task 1: Opening pictures

**Files:** Create `pictures/package.blood`, `pictures/read.blood`, `pictures/read_tests.blood`. Modify `workspace.blood`.

**Interfaces — produces** (namespace `traylit.pictures`):
- `pub enum Error { TooLarge, Unreadable, TooLargeForWebp }` (`@derive(Eq)`)
- `pub fn read(bytes: [u8], max_pixels: u64) -> image.Image fails { Error }`: decodes and turns upright. `.TooLarge` above `max_pixels`.
- `pub const MAX_PIXELS: u64 = 400_000_000` (as `ref:src/pictures.rs`)
- `priv fn orientation(bytes: [u8]) -> u32`: 1 to 8, and 1 if there is none or it is damaged. Reads JPEG APP1, WebP `EXIF` and PNG `eXIf`, in both byte orders.
- `priv fn upright(img: image.Image, orientation: u32) -> image.Image`

- [ ] **Step 1: Failing tests.** A 3 × 2 PNG with six different pixels and an `eXIf` chunk, once for each orientation 1 to 8: `read` gives the pixels of the upright picture, written out in the test for all eight. An EXIF block cut at every length from 0 to its own never traps and gives 1 or the right value (property test). `max_pixels: 5` gives `.TooLarge`; `"nope"` gives `.Unreadable`.
- [ ] **Step 2: Run** `tools\b.cmd blood test pictures`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the four functions.
- [ ] **Step 4: Run** the tests. Expected: pass.
- [ ] **Step 5: Commit** `feat(pictures): open pictures upright`.

### Task 2: Image filters and saving

**Files:** Create `pictures/filters.blood`, `pictures/save.blood` and their tests.

**Interfaces — produces:**
- `pub fn apply(kind: str, option: str, move img: image.Image) -> image.Image fails { Error, BadOption }` for `crop effects blur pixel sharpen avatar border rotate resize`; `convert` and `jpeg` return the picture as it is.
- `pub fn save(img: image.Image, format: str, quality: u32) -> Vec<u8> fails { Error }` for `png`, `jpg`, `webp`. `jpg` puts the picture on white first (`image.flatten_rgba(img, 0xffffff)`). WebP holds at most 16,384 pixels a side; a larger picture gives `.TooLargeForWebp`.
- `pub struct BadOption {}`

Exact behaviour, from `ref:src/extras.rs` and `ref:src/pictures.rs`:

| Tool | Rule |
|---|---|
| crop | Ratio a:b: width `min(w, h·a/b)`, height `min(h, w·b/a)`, at least 1, from the middle |
| effects | `gray`: (2126r + 7152g + 722b) / 10000. `negative`: 255 − c. `warm`: hue −12°, then contrast 10 |
| hue | The usual SVG `hueRotate` matrix, clamped, fractions dropped |
| contrast c | `((v/255 − 0.5)·((100+c)/100)² + 0.5)·255`, clamped |
| blur | Gauss with sigma 2, 5 or 10, radius `ceil(3·sigma)`, edges repeated |
| sharpen | Blur with sigma 1, 2 or 4. Where a channel differs by more than 5, add the difference |
| pixel | Down to `max(1, w/k)` × `max(1, h/k)` with `.Bilinear`, back up with `.Nearest` |
| avatar | Middle square, Lanczos to n, alpha × `clamp(n/2 + 0.5 − distance, 0, 1)` from the pixel's centre |
| border | k white pixels on every side, the picture laid over white |
| rotate | left, right, half, mirror |
| resize | Longest edge n (16 to 16384) with Lanczos. A smaller picture stays as it is |

Alpha is never changed by a colour filter. Blur and sharpen work on premultiplied colours, which QUANT does not do: it avoids coloured fringes around see-through parts.

- [ ] **Step 1: Failing tests.** One test per row above with small pictures and exact pixels (hue and contrast on `(200, 100, 50)`, computed in the test from the formula). Blur: a single white opaque pixel in black keeps its sum within 1 %, is symmetric, and a red opaque square beside fully transparent green stays pure red. Resize: 400 × 200 to 100 gives 100 × 50; 80 × 40 to 100 stays. A 1 × 1 picture passes through every tool. `apply("blur", "3", ..)` gives `BadOption`. `save(half transparent black, "jpg", 92)` decodes to about (127, 127, 127).
- [ ] **Step 2: Run**, expected: fail. **Step 3: Implement.** The Gauss runs as two passes of `f32` rows. **Step 4: Run**, expected: pass.
- [ ] **Step 5: Time it** with a release build: blur High on 4000 × 3000 takes under 2 s. If not, use three box passes and note it.
- [ ] **Step 6: Commit** `feat(pictures): filters and saving`.

### Task 3: QR codes

**Files:** Create `pictures/qr.blood`, `pictures/qr_tests.blood`.

**Interfaces — produces:**
- `pub fn qr_modules(text: str) -> Vec<Vec<bool>> fails { QrTooLong }`: error correction M, byte mode, the smallest version from 1 to 40, the mask with the lowest penalty.
- `pub fn qr_picture(text: str) -> image.Image fails { QrTooLong }`: a quiet zone of 4 modules, scale `max(4, 1024 / (width + 8))` (`ref:src/pictures.rs` `qr`).

- [ ] **Step 1: Failing tests.** A reader written in the test undoes the mask, takes the blocks apart, checks that every Reed-Solomon syndrome is 0, and returns the text: it equals the input for random text of 0 to 2331 bytes (property test) and for `"příliš žluťoučký 👍"`. 2331 bytes fit version 40, 2332 give `QrTooLong`. The format bits for mask 0 to 7 at level M equal the eight values printed in ISO 18004. ffmpeg's `quirc` filter, a reader we did not write, reads three of the pictures back: one word, 300 bytes, and Czech text.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass).
- [ ] **Step 5: Commit** `feat(pictures): QR codes`.

### Task 4: The child process and the twelve picture tools in the engine

**Files:** Create `engine/work.blood` and tests. Modify `engine/argv.blood`, `job.blood`, `error.blood`, `app/main.blood`, `app/worker.blood`.

**Interfaces — produces:**
- `pub struct Programs { pub tools_dir: str, pub worker: str, pub models_dir: str }`. `worker` is the path of `Traylit.exe`; `""` does the work in this process, for tests.
- `pub fn process(job: Job, output: str, programs: Programs, cancel: ..) -> Vec<str>` replaces the version that returned one path. All results of one source.
- `pub fn work(args: Vec<str>) -> u8`: what `Traylit.exe --work <kind> <option> <cs|en> <source> <work folder>` does. On failure it writes `traylit-error:<code>` to stderr and returns 1.
- `priv fn error_code(e: Error) -> str` and `priv fn error_from(code: str) -> Option<Error>`, inverse to each other.
- New errors, with texts from `ref:src/pictures.rs`: `PictureTooLarge` ("Choose an image up to 400 megapixels."), `PictureUnreadable` ("This image format can't be opened."), `TooLargeForWebp` ("WebP allows at most 16384 pixels a side. Choose PNG or JPG."), `NoText`, `TextTooLong`, `OutOfMemory` ("The file is too large for this PC, or it is damaged."), used when the child ends without a code.

Result names (English / Czech): `rotated`/`otoceno`, `converted`/`prevod`, `resized`/`zmenseno`, `QR code.png`/`QR kod.png`; the other tools keep their id, as in QUANT (`photo - blur.png`). `jpeg` saves `.jpg`, `convert` its option, the rest `.png`.

- [ ] **Step 1: Failing tests.** `error_from(error_code(e)) == e` for every error without data. Every one of the 12 tools makes a file of the right name, folder and size from a 64 × 48 PNG, in both languages. `qr` with `" "` gives `NoText`. With `worker` set to a program that exits with 3 and says nothing, the error is `OutOfMemory`, and no work folder is left. A cancel while the child sleeps ends it within 1 s.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). `main` handles `--work` before it looks for a running copy, opens no window and takes no tray icon.
- [ ] **Step 5: Check for real:** `out\Traylit.exe --work blur 10 en photo.jpg folder` makes the file and leaves no process.
- [ ] **Step 6: Commit** `feat(engine): picture tools in a child process`.

### Task 5: Several files, several results, and the QR page

**Files:** Modify `app/state.blood`, `msg.blood`, `update_job.blood`, `draw_job.blood`, `worker.blood`, `notices.blood`, `core/catalog.blood`; tests beside them.

**Interfaces — produces:**
- `JobOrder { jobs: Vec<Job>, output }`. The worker runs them in turn and stops at a cancel.
- `pub struct Outcome { pub made: Vec<str>, pub failed: Vec<(str, Error)>, pub cancelled: bool }` replaces the old enum. `failed` holds the source's file name.
- `priv fn takes_many(id: str) -> bool`: `mega` and `paper`.
- `Msg.Reveal(u64)`: the result at this index.

Behaviour, from `ref:src/tools.rs` 1575 to 2075: with several files the title is `3  ·  first name`, and the drop area says "Select or drop files". Each result gets its own row; a list longer than the page scrolls. With one source an error stands alone; with more it reads `name: reason; name: reason`. "Show file when finished" shows the first result only. `qr` has a text area in place of the file, and its button is off while the text is blank.

- [ ] **Step 1: Failing tests.** Three files where the second fails: two rows and one message naming the second. A cancel during the second keeps the first result. Drop three files on `blur`: the first is taken, with the "Choose just one file." notice, as now. QR: button off for `" \n"`, on for text, and the job's `source` is the text. All 12 tools of Task 4 are in `PORTED` (51 tools), and their cards no longer say "Soon".
- [ ] **Step 2 to 4:** run (fail), implement, run (pass).
- [ ] **Step 5: Try all 12** in the real app with a phone photo that has an EXIF turn.
- [ ] **Step 6: Commit** `feat(app): twelve picture tools, several files and results`.

### Task 6: Mega Converter

**Files:** Create `engine/mega.blood`, `engine/mega_tests.blood`. Modify `app/draw_job.blood`, `update_job.blood`.

**Interfaces — produces:**
- `pub fn mega_formats(sources: Vec<str>) -> Vec<str>`: what all of them can become, in the first one's order (`ref:src/tools.rs` `formats`, `shared_formats`). Empty if nothing.
- `pub fn mega_args(source: str, format: str, quality: str, out: str) -> Vec<str>`: exactly `ref:src/mega.rs` `convert`, with `-threads 8`.
- `priv fn jpeg_pdf(jpeg: [u8], w: u32, h: u32) -> Vec<u8>`: one A4 page (`ref:src/mega.rs` `pdf`).

The option is `format:quality`, `quality` being `normal`, `small` or `high`. Result name: `photo - Traylit.webp`.

- [ ] **Step 1: Failing tests.** The argument list for every format at every quality, against a table in the test copied from the reference. The reference's `mixed_files_offer_only_what_works_for_all` cases. The matrix: all 34 formats at `normal` from a video, a picture or subtitles are made for real and read back by `ffprobe` with the right kind of stream. A picture with a see-through half becomes a JPG whose right half is over 250. The PDF starts with `%PDF-1.4` and ends with `%%EOF`.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). The page has a format list, a quality choice, and, for files with nothing in common, "These files have no action in common. Select each kind separately."
- [ ] **Step 5: Commit** `feat: Mega Converter`.

### Task 7: PDF pages and text, and Documents & PDF

**Files:** Create `vision/package.blood`, `vision/vision.blood`, `vision/native/pdf.cpp`, `engine/paper.blood` and tests. Modify the app's file page.

**Interfaces — produces:**
- `traylit.vision`: `pub fn pdf_pages(path: str) -> u32 fails { PdfError }`, `pub fn pdf_page_png(path: str, page: u32, out: str) fails { PdfError }` (longest edge 2400 px), `pub fn pdf_page_text(path: str, page: u32) -> str fails { PdfError }`; `pub enum PdfError { CannotOpen, NoLanguage, Failed }`.
- `pub fn paper_actions(sources: Vec<str>) -> Vec<str>`: the shared ones of `to-pdf`, `pdf-png`, `ocr-pdf`, `compress-pdf`.
- `pub fn find_program(name: str, tools_dir: str) -> Option<str>`: the tools folder, `PATH`, LibreOffice's and Ghostscript's usual folders (`ref:src/document.rs` `command`).
- Errors with the texts of `ref:src/document.rs` `explain`: `NeedsOffice`, `NeedsGhostscript`, `NoOcrLanguage`, `PdfUnreadable`, `PdfNotSmaller`, `WrongAction`.

Names: `a - page-01.png` (as many digits as the last page has), `a - OCR.txt` with `--- 1 ---` before each page, `a - small.pdf`, `a.pdf`. Pictures become PDF through Task 6 with `pdf:high`.

- [ ] **Step 1: Failing tests.** Windows opens Task 6's picture PDF and finds 1 page. An 11-page PDF written by the test, named `žluť 100%d.pdf`: 11 pictures of height 2400 named `page-01` to `page-11`; the text has "1002" before "1011". A text file called `.pdf` gives `PdfUnreadable`. `file_url("C:\\a b\\ž") == "file:///C:/a%20b/%C5%BE"`. The exact LibreOffice and Ghostscript argument lists. Without the programs: `NeedsOffice` and `NeedsGhostscript`.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). WinRT runs in the child process, on a thread of its own with a multithreaded apartment.
- [ ] **Step 5: Try** a real scanned PDF in the app.
- [ ] **Step 6: Commit** `feat: Documents & PDF`.

### Task 8: Fit and Reframe

**Files:** Create `engine/video.blood`, `engine/video_tests.blood`.

**Interfaces — produces:**
- `priv fn fit_plan(limit_mb: u64, seconds: f64, has_sound: bool) -> (f64, f64)`: video and sound bit rates. `priv fn fit_edge(rate: f64) -> u32`: 426, 854, 1280, 1920, 3840 below 250 000, 650 000, 1 600 000, 4 500 000 and above.
- `priv fn focal(frame: [u8], before: [u8], last: f64) -> f64` and `priv fn pan_script(frames: [u8]) -> str`, on 96 × 54 gray frames.
- Error `FitLimit`: "This video needs a higher size limit. Increase the MB value."

All numbers from `ref:src/workshop.rs` lines 19 to 230: the limit is n · 1 000 000 bytes, up to three tries, each with two passes, the rate × 0.95 · limit / actual after a miss.

- [ ] **Step 1: Failing tests.** `fit_plan(10, 60.0, true)` and `(1, 3600.0, false)` against values worked out in the test. `focal` stays put for the same frame twice, moves at most 0.15 toward a block that moves, and ignores a change under 0.04. For real: a 20 s test clip fits under 1 MB; an hour-long limit case gives `FitLimit` without starting ffmpeg twice; a 640 × 360 clip becomes 1080 × 1920 with both options and keeps its sound.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). **Step 5: Commit** `feat: Fit and Reframe`.

### Task 9: Remove background

**Files:** Create `vision/native/onnx.cpp`, `vision/native/onnxruntime_c_api.h` (v1.17.1, MIT, with its notice in `vision/native/LICENSE-onnxruntime`), `engine/cutout.blood`. Modify `tools/setup.ps1`, `tools/build.cmd`, `README.md`.

**Interfaces — produces:**
- `traylit.vision`: `pub fn model_open(path: str, runtime_dir: str) -> Model fails { ModelError }`, `pub fn Model.run(m: Model, shape: [u64], input: [f32]) -> Vec<f32> fails { ModelError }`, `pub fn Model.close(move m: Model)`; `pub enum ModelError { NoRuntime, BadModel, Failed }`. It asks for API 14, uses 4 threads, and takes `onnxruntime.dll` from `runtime_dir`, else from System32.
- `priv fn cutout_input(img: image.Image) -> Vec<f32>` and `priv fn with_mask(img: image.Image, mask: [f32]) -> image.Image fails { Error }` (`ref:src/pictures.rs` `cutout`): 320 × 320 Lanczos, divided by the largest channel value, mean (0.485, 0.456, 0.406), spread (0.229, 0.224, 0.225). A mask with a range under 0.00001 gives `NoSubject`: "Can't find the foreground. Try a more distinct subject."

`setup.ps1` puts the model in `.toolchain/models/u2netp.onnx` and refuses any SHA-256 but `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`, the one QUANT ships. `build.cmd` copies it to `out/models/`.

- [ ] **Step 1: Failing tests.** `cutout_input` of a plain picture: the three exact numbers. `with_mask` keeps the colours and multiplies alpha; a flat mask gives `NoSubject`. With the model (skipped with a message if it is missing): a red disc on white keeps alpha over 200 in its middle and under 30 in the corners.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). **Step 5: Try** three real photos. Result name: `no background` / `bez pozadi`.
- [ ] **Step 6: Commit** `feat: Remove background`.

### Task 10: Voice Split

**Files:** Create `vision/native/hash.cpp` (SHA-256 through Windows' own BCrypt), `engine/split.blood` and tests.

**Interfaces — produces:**
- `traylit.vision`: `pub fn sha256(path: str) -> Option<str>`, in lower case.
- `priv fn split(pcm: [f32], three: bool, voice: |[f32]| -> Vec<f32>, backing: |[f32]| -> Vec<f32>) -> Vec<Vec<f32>>` for one block, so that tests can give their own "models".
- Errors `DownloadFailed` ("Couldn't download the models. Check your connection.") and `BadDownload`.

The algorithm is `ref:src/split.rs` `render`: Hann window of 4096, hop 1024, blocks of 512 frames with 16 of context, soft masks, and for three tracks a median over 13 in time and in frequency. The two models, the archive's address and all three SHA-256 values are in that file. Models live in `%APPDATA%\Traylit\Models`, unpacked beside and moved in only when both match. Tracks: `song - Voice.flac`, `Background`, or `Voice`, `Music`, `Effects` (Czech: `Hlas`, `Pozadi`, `Hudba`, `Efekty`; QUANT always uses English here).

- [ ] **Step 1: Failing tests.** With "models" that return ones for voice and zeros for backing, the voice track equals the input within 0.001 and the rest is silent; swapped, the other way round. The tracks always add up to the input within 0.001 (property test, 1 to 3 blocks and odd lengths). A model file with a wrong hash is fetched again, and a failed download leaves no folder behind (with `curl` pointed at a local file).
- [ ] **Step 2 to 4:** run (fail), implement, run (pass).
- [ ] **Step 5: Try** a real song, both options, and cancel once in the middle. Note the time it takes for 4 minutes of music.
- [ ] **Step 6: Commit** `feat: Voice Split`.

### Task 11: Color Finder, Photo palette and Image info

**Files:** Create `pictures/look.blood`, `app/loader.blood`, `app/draw_photo.blood`, `app/update_photo.blood` and tests. Modify `host/native/shell.cpp` only if the wheel position is missing.

**Interfaces — produces:**
- `pub fn main_colors(img: image.Image) -> Vec<Rgb>`: up to 12, by count, from cells of 32 levels a channel, each shown by its first colour, alpha over 15 (`ref:src/tools.rs` `photo`).
- `pub struct View { pub center: (f64, f64), pub scale: f64 }` with `fitted`, `zoomed(at, factor)`, `moved`, `pixel_at`, following `ref:src/tools.rs` `inspect`. Starting scale `min(cover, 3 · fit, max(fit, 48))`; the range is `fit` to `max(fit, 48)`.
- `pub fn render_view(img: image.Image, view: View, w: u32, h: u32, marked: (u32, u32)) -> image.Image`: the visible part, nearest pixel from scale 1 up, grid lines from 12 up, and the two rings around the marked pixel.
- `app/loader.blood`: `LoadOrder { Photo(str), Thumb { path, size, modified }, List(str), Frame { path, seconds } }`, `Loaded { .. }`, one task, newest photo first; an answer for something no longer shown is dropped.

These pages open pictures inside the app, up to 100 megapixels ("This picture is too large to look at here."). Behaviour as the reference: click picks a pixel, arrows move it by one, the wheel and `+`/`−` zoom, dragging moves, a double click fits; X and Y boxes; HEX button and RGB click copy; palette chips copy; Image info copies `w × h px · ratio : 1`.

- [ ] **Step 1: Failing tests.** `pixel_at` and `render_view` agree for every point of a 10 × 10 picture at scales 0.5, 1, 12 and 48. Zooming at a point keeps the pixel under it. The view never leaves the picture (property test). A picture of three colours gives those three in order. Page tests: arrows at the edges stop, the copied text is exact, a second photo replaces the first even if it loads faster.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass). The rendered view is uploaded with `Window.replace_image`, and only when it has changed.
- [ ] **Step 5: Measure** dragging a 12-megapixel photo in the maximized window: under 25 % of one core.
- [ ] **Step 6: Commit** `feat: Color Finder, Photo palette and Image info`.

### Task 12: What the library knows and does

**Files:** Create `engine/library.blood` and tests. Modify `host/native/shell.cpp`, `host/host.blood`, `app/leftovers.blood`.

**Interfaces — produces:**
- `pub struct Entry { pub path: str, pub name: str, pub kind: Kind, pub size: u64, pub modified_ns: i64 }`; `pub enum Kind { Clip, Recording, Voice, Video, Audio, Image, Document }`.
- `pub fn library(folder: str) -> Vec<Entry>`: the output folder and its eight subfolders, newest first. Names of `QUANT`, `Quiver` and `Vectra` captures are recognised. QUANT leaves documents out; Traylit lists PDF and text files, because plan 2 makes them.
- `pub fn check_name(name: str, extension: str) -> Option<str>`: the whole new file name, or `.None` for one Windows does not allow (`ref:src/engine.rs` `rename_entry`, `reserved`).
- `pub fn export(files: Vec<str>, folder: str, cancel: ..) -> (Vec<str>, Option<Error>)`: copies that never replace a file.
- `pub fn unchanged(folder: str, entry: Entry) -> bool`: still inside, not a link, same size and time.
- Host: `trash(path) -> bool` (IFileOperation with the reference's flags, on a thread of its own), `move_file(from, to) -> MoveResult` (never replaces), `copy_files(paths) -> bool` (`CF_HDROP`).

- [ ] **Step 1: Failing tests.** The reference's own cases for subfolders, renamed captures, reserved names (`CON`, `com1.txt`, `LPT¹`) and rename. `unchanged` is false after one more byte, for a path with `..`, for a link and for a file outside. An export over an existing name gets ` (2)`; a cancel leaves no part file. Host: `move_file` onto an existing file changes nothing.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass).
- [ ] **Step 5: Probe** `trash` with a file made for it in a temporary folder: it is in the Recycle Bin afterwards, and nothing else changed.
- [ ] **Step 6: Commit** `feat: library list, export, rename and trash`.

### Task 13: The Library page

**Files:** Create `app/draw_library.blood`, `app/update_library.blood` and tests. Modify `state.blood`, `draw_shell.blood`, `update.blood`, `core/prefs.blood` (`look.start` can be `library`).

Behaviour, from `ref:src/media.rs` 540 to 1142:
- A sidebar entry "Library" / "Knihovna" after Favorites.
- Filter by kind, four orders (newest, oldest, name, size), search by name, refresh, open folder.
- Rows with thumbnail, kind badge, name, date and size; on a row rename, copy, show in folder, recycle bin.
- Click opens; Ctrl or Shift + click and the checkbox select; Ctrl+A selects all shown; Esc clears. The bar at the bottom: select all, copy, export, recycle bin, clear.
- Recycle bin and rename ask on a page of their own, with the reference's words.
- A picture opens in the app, fitted, with arrows to the next and the previous one. Everything else opens in the usual program.
- Thumbnails come from the loader (`ref:src/engine.rs` `thumbnail`, 480 × 270), are kept in `%APPDATA%\Traylit\thumbs`, and only rows on screen ask for one. At most 200 stay uploaded.
- Only the rows in view are built, so 5000 files scroll as well as 50.

- [ ] **Step 1: Failing tests.** Filter, order and search together. Shift + click selects the rows between. The question names the file or the count, Cancel changes nothing, and Accept asks the host once for each file. A file that is no longer `unchanged` is not trashed: "The file changed or left the library. Refresh the list." A failed rename keeps the typed name. The page passes the layout lint at the two standard sizes in both languages, empty and full. With 5000 entries a frame declares fewer than 60 rows.
- [ ] **Step 2 to 4:** run (fail), implement, run (pass).
- [ ] **Step 5: Measure** with 5000 small files: the page opens in under 0.5 s and scrolls under 25 % of one core.
- [ ] **Step 6: Commit** `feat(app): the Library page`.

### Task 14: Frame preview, and checking everything

**Files:** Modify `app/draw_job.blood`, `update_job.blood`, `README.md`; create `docs/superpowers/plans/2026-12-26-traylit-2-decisions.md`.

- [ ] **Step 1: Failing test.** In Video frame, a new time asks the loader for a frame 0.2 s after the last change, only the newest answer is shown, and a time past the end says "Preview unavailable".
- [ ] **Step 2 to 4:** run (fail), implement (`ref:src/tools.rs` `frame_ui`), run (pass).
- [ ] **Step 5: Every new tool in the real app**, one by one, each option, as after plan 1: a phone photo, a see-through PNG, a broken file, a name with accents.
- [ ] **Step 6: The library in the real app** in a test output folder: select, copy into Explorer, export, rename, recycle bin and back.
- [ ] **Step 7: Measure** start time, memory after 50 pictures, idle CPU, and compare with plan 1 (0.2 s, 138 MB, under 1 %).
- [ ] **Step 8:** Write the decisions document, update the README's tool count, run all tests, commit `docs: finish plan 2`.
