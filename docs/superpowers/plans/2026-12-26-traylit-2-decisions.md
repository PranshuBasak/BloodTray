# Traylit plan 2: decisions and open items

Decisions made while building plan 2. Any of them can be changed.

## Decisions you might want to change

| Decision | Why | If you disagree |
|---|---|---|
| Pictures up to 67 megapixels (the plan said 400 for the tools and 100 for the photo pages) | A hard limit in Blood's `image` package | Needs our own decoders |
| Library: the box that selects a file is always visible | QUANT shows it only under the pointer, where the keyboard and screen readers cannot reach it | Show it on hover |
| Library: kind and order open as a row of choices over the list | We have no combo boxes | none |
| TIFF, AVIF, ICO, TGA and PPM open in your usual program, not on the page | Blood cannot read them | Convert them with ffmpeg first |
| An export goes on after a file that fails, and names it | QUANT stops at the first | none |
| See-through parts count as white when the background is removed | QUANT shows the model whatever colour lies hidden there | none |
| Video frame: the slider ends where the video does | Ours ran to 24 hours; QUANT does this too | none |
| A file that does not say its length (some browser recordings) gets "Convert the video to MP4 first" in Fit | QUANT shows a raw error | none |

## Changes to the plan

- A job carries its further files in `Job.more`, and an outcome stays an enum with a third case, `Partly`.
- The child process leaves its results in `made` inside the work folder. It gets the tools and models folders as arguments.
- `vision` opens a PDF once for all its pages. Windows' page size is multiplied by the screen's scale, which is divided out again.
- SHA-256 comes from Blood's `std`, and the FFT for Voice Split is our own. Blood's `audio` package would bring file access and sound devices along.
- Recycling and renaming are in `vision`, away from the window's thread. An export is an ordinary job.
- Voice Split reads the file before it downloads the models, so a file without sound is refused at once.
- The clean-up at start knows the files of the longer jobs, and looks into the models folder too.

## Found in the finished app, and fixed

- A click with Ctrl or Shift opened the file: the keys were read after they had been let go.
- The UI library has room for 256 pictures on Windows, and our icons took 208. The icon at the head of a page is now loaded when its tool opens, and the library keeps 60 small pictures. A test guards the total.
- TGA and ICO files had no small picture.
- Enter on "Cancel" accepted the question before a file is recycled or renamed. (Found by the review.)
- Fast scrolling asked for small pictures twice and used up the room for them. Eight are on their way at once now. (Review.)
- A new name that starts with a dot is refused, as the library leaves such files out. (Review.)
- The list was empty after a change to the compact layout at its end.

## Measured on this PC

| What | Result |
|---|---|
| Start to window | 0.3 s, also with 5000 files in the library |
| Memory | 86 to 97 MB; 195 MB with a 9-megapixel photo open |
| Idle | under 0.2 % of one core |
| Voice Split | 2.6 s a minute of music, 4.3 s for three tracks |
| Dragging a photo in the maximized window | 10 ms a step. The plan wanted a quarter of a core; at 60 steps a second this is over half |

## Not tried in the finished app

- Dropping files from Explorer, choosing several files at once, and choosing a folder for an export. The tests cover what follows them.
- Word, Excel and PowerPoint files, and smaller PDFs: LibreOffice and Ghostscript are not on this PC.

## Small issues left open

- Leaving the page while files are being recycled or a file is renamed, and opening another question at once: the late answer closes the new question.
- A cancelled job with several files says "Cancelled" in the colour of an error.
- Quitting while many files are being recycled lets that finish first, without a window.
- On a drive without a Recycle Bin, Windows asks before it deletes for good; if you agree, the banner still says "Moved to Recycle Bin".
- With thousands of files selected, the list does more work than it needs to.
- The small picture of a see-through PNG has a dark ground the first time and a white one later.
- `%APPDATA%\Traylit\thumbs` is never cleaned up, and a crash during an export can leave a `.part` file.
