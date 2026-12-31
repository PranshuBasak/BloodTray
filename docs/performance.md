<!-- Written by docs/make-tools.mjs from performance.in.md and the measurements in bench/. -->
# Performance

BloodTray and QUANT 1.27.0 at the same jobs, with the same files and the same ffmpeg, on the same PC.

**Of 48 measured jobs BloodTray is faster at 44, 4 are even, and QUANT is faster at 0.** Below 5 % difference they count as even, as one run differs that much from the next.

- [The program itself](#the-program-itself)
- [The tools](#the-tools)
- [Where the speed comes from](#where-the-speed-comes-from)
- [What to keep in mind](#what-to-keep-in-mind)

You can also [drag the two over each other](https://bloodtray.pranshubasak.site/compare), or
[run the test on your PC](../bench/README.md).

## The program itself

| | BloodTray | QUANT |
|---|--:|--:|
| From the start to the window | **142 ms** | 151 ms |
| Memory while hidden in the tray | **2 MB** | 88 MB |
| Memory with the window open | 144 MB | **116 MB** |
| Memory promised by Windows, window open | 191 MB | **70 MB** |
| Processor, window open and nothing to do | 0.16 % of a core | **0.12 % of a core** |
| Processor, hidden | **0.04 % of a core** | 0.16 % of a core |
| The program | **7.9 MB** | 16.9 MB |
| Its folder | **29 MB** | 380 MB |
| The download | **11.6 MB** | 147.7 MB |

- **Memory with the window open is QUANT's win.** Blood's window library is young and generous.
- **Hidden, BloodTray gives its memory back to Windows.** Opening the window brings it back. So the small number says how
  little it takes from other programs while it waits, not how little it would need to work.
- **The download can't be compared directly.** QUANT's has ffmpeg, Node.js and yt-dlp in it. With BloodTray you install
  ffmpeg yourself, and it fetches the other two when a tool needs them.
- The sizes of folder and download are those of BloodTray 1.0.0, as 1.1.0 isn't packed yet.

## The tools

| Tool | Job | BloodTray | QUANT | BloodTray is faster by |
|---|---|--:|--:|--:|
| Word count | counting 3.7 MB of text | 0.32 ms | 12.9 ms | 40.2 × |
| Letter case | 3.7 MB of text to ABC | 8.2 ms | 15.4 ms | 1.9 × |
| Letter case | 3.7 MB of text to abc | 8.4 ms | 17.4 ms | 2.1 × |
| Letter case | 3.7 MB of text to Abc | 24.7 ms | 172 ms | 7.0 × |
| Clean lines | sorting 60,000 lines | 13.8 ms | 15.0 ms | 1.1 × |
| Clean lines | removing repeats from 60,000 lines | 6.1 ms | 11.4 ms | 1.9 × |
| JSON formatter | making 4 MB of JSON readable | 11.4 ms | 13.5 ms | 1.2 × |
| JSON formatter | making 4 MB of JSON small | 8.5 ms | 11.9 ms | 1.4 × |
| Base64 | encoding 3.7 MB of text | 1.0 ms | 4.3 ms | 4.3 × |
| URL encoding | escaping 3.7 MB of text | 11.9 ms | 18.7 ms | 1.6 × |
| Convert image | a photo of 12 megapixels to JPG | 173 ms | 7.55 s | 43.6 × |
| Convert image | a photo of 12 megapixels to PNG | 150 ms | 244 ms | 1.6 × |
| Convert image | a photo of 12 megapixels to WEBP | 145 ms | 162 ms | 1.1 × |
| Resize image | a photo of 12 megapixels to 1280 pixels | 113 ms | 290 ms | 2.6 × |
| JPEG compression | a photo of 12 megapixels at 75 % | 133 ms | 3.39 s | 25.6 × |
| Crop image | a photo of 12 megapixels | 142 ms | 153 ms | 1.1 × |
| Rotate image | a photo of 12 megapixels | 170 ms | 231 ms | 1.4 × |
| Photo filters | a photo of 12 megapixels, gray | 109 ms | 129 ms | 1.2 × |
| Photo filters | a photo of 12 megapixels, warm | 165 ms | 370 ms | 2.3 × |
| Photo filters | a photo of 12 megapixels, negative | 156 ms | 180 ms | 1.2 × |
| Blur image | a photo of 12 megapixels | 198 ms | 647 ms | 3.3 × |
| Sharpen | a photo of 12 megapixels | 205 ms | 576 ms | 2.8 × |
| Pixelate | a photo of 12 megapixels | 93.0 ms | 320 ms | 3.4 × |
| Round avatar | a photo of 12 megapixels | 94.1 ms | 198 ms | 2.1 × |
| White border | a photo of 12 megapixels | 161 ms | 259 ms | 1.6 × |
| Create QR code | a QR code for a link | 5.4 ms | 5.9 ms | 1.1 × |
| Video speed | 10 seconds of 1080p video | 1.14 s | 1.82 s | 1.6 × |
| Frame rate | 10 seconds of 1080p video | 1.77 s | 3.03 s | 1.7 × |
| Video size | 10 seconds of 1080p video | 1.22 s | 1.67 s | 1.4 × |
| Rotate video | 10 seconds of 1080p video | 1.55 s | 2.87 s | 1.9 × |
| Video crop | 10 seconds of 1080p video | 1.17 s | 1.83 s | 1.6 × |
| Loop video | 10 seconds of 1080p video | 3.14 s | 5.58 s | 1.8 × |
| Convert to MP4 | 10 seconds of 1080p video | 1.60 s | 2.72 s | 1.7 × |
| Mute video | 10 seconds of 1080p video | 1.64 s | 1.68 s | even |
| Compress video | 10 seconds of 1080p video | 1.64 s | 2.12 s | 1.3 × |
| Video to GIF | the first 3 seconds of a video | 1.36 s | 1.36 s | even |
| Video frame | one frame of a video | 339 ms | 465 ms | 1.4 × |
| Normalize audio | one minute of speech | 1.95 s | 1.97 s | even |
| Reduce noise | one minute of speech | 506 ms | 613 ms | 1.2 × |
| Mono audio | one minute of speech | 242 ms | 315 ms | 1.3 × |
| Audio speed | one minute of speech | 290 ms | 314 ms | 1.1 × |
| Bass boost | one minute of speech | 385 ms | 464 ms | 1.2 × |
| Fade in | one minute of speech | 351 ms | 464 ms | 1.3 × |
| Shorten pauses | one minute of speech | 344 ms | 462 ms | 1.3 × |
| Audio volume | one minute of speech | 377 ms | 464 ms | 1.2 × |
| Extract audio | the sound of a video as MP3 | 163 ms | 162 ms | even |
| Duplicate | 2,000 files with 500 copies | 126 ms | 230 ms | 1.8 × |
| Disk map | a folder with 42,000 files | 64.3 ms | 87.4 ms | 1.4 × |

One number stands out: saving a JPEG. QUANT 1.27.0 writes that file in tiny pieces, without a buffer. So this is a slip and
not a difference between languages.

## Where the speed comes from

BloodTray 1.0.0 was **slower** than QUANT at most picture and text tools. A language alone doesn't make a program fast. It
took three things.

### What Blood brings along

- Machine code by LLVM, as with Rust and C++, and no garbage collector.
- Ownership: the compiler knows that nobody else changes a value, and can keep it in a register.
- By default it builds for processors with AVX2, so 32 bytes fit into one register. QUANT builds for older ones, and runs on
  older PCs therefore.
- Threads that the compiler checks. Two that write to the same place don't compile, so it is cheap to try.

### Doing less

| Where | What isn't done any more |
|---|---|
| Duplicates | Reading files whose size nobody else has, and all of a file whose first 64 KB differ |
| Video to GIF | Reading the film before the part that is wanted |
| Clean lines | Moving texts while sorting. Only their places are moved |
| QR code | A list for each pixel. Each row is made once |
| Disk map | A new buffer for every folder, and a text for every name |
| Waiting | Looking 20 times a second for news that won't come |

### Doing much at once

| Where | How |
|---|---|
| Word count, letter case | 32 letters with one instruction ([core/text.blood](../core/text.blood)) |
| Blur, sharpen, colour filters | 8 or 32 values with one instruction, and all processors ([pictures](../pictures)) |
| Saving a PNG | Cut into strips that are packed side by side ([pictures/png.blood](../pictures/png.blood)) |
| Rotate | In small squares that fit into the processor's cache ([pictures/read.blood](../pictures/read.blood)) |
| Duplicates | Six files at a time ([files/twins.blood](../files/twins.blood)) |
| Disk map | Eight folders at a time ([files/scan.blood](../files/scan.blood)) |
| Video and sound | ffmpeg may use every processor ([engine/argv.blood](../engine/argv.blood)) |

Modules [6](https://bloodtray.pranshubasak.site/learn/06-text), [7](https://bloodtray.pranshubasak.site/learn/07-pictures) and
[15](https://bloodtray.pranshubasak.site/learn/15-speed) of the course explain each of these with experiments.

### What nothing can change

ffmpeg is the same program in both. The internet is as fast as it is. A minute of recording takes a minute.

## What to keep in mind

- **One PC.** 12th Gen Intel(R) Core(TM) i7-1255U, 16 GB of memory, Windows 11, on 2027-01-01.
- **Fair turns.** The two take turns, a first round isn't counted, and the number is the median of five.
- **The real path.** What is timed is what a page does when you press its button, with the start of the child process for
  pictures.
- **Not measured:** downloads, recording, live sound and the phone tools. Their speed is that of the network, the graphics chip or
  real time.
- **BloodTray 1.1.0 isn't released yet.** The released 1.0.0 doesn't have these improvements.
