<!-- Written by docs/make-tools.mjs from performance.in.md and the measurements in bench/. -->
# Performance

BloodTray and QUANT {{quant}} at the same jobs, with the same files and the same ffmpeg, on the same PC.

**{{summary}}** Below 5 % difference they count as even, as one run differs that much from the next.

- [The program itself](#the-program-itself)
- [The tools](#the-tools)
- [Where the speed comes from](#where-the-speed-comes-from)
- [What to keep in mind](#what-to-keep-in-mind)

You can also [drag the two over each other](https://bloodtray.pranshubasak.site/compare), or
[run the test on your PC](../bench/README.md).

## The program itself

{{app}}

- **Memory with the window open is QUANT's win.** Blood's window library is young and generous.
- **Hidden, BloodTray gives its memory back to Windows.** Opening the window brings it back. So the small number says how
  little it takes from other programs while it waits, not how little it would need to work.
- **The download can't be compared directly.** QUANT's has ffmpeg, Node.js and yt-dlp in it. With BloodTray you install
  ffmpeg yourself, and it fetches the other two when a tool needs them.
- The sizes of folder and download are those of BloodTray 1.0.0, as {{version}} isn't packed yet.

## The tools

{{jobs}}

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

- **One PC.** {{processor}}, {{memory}} of memory, Windows 11, on {{date}}.
- **Fair turns.** The two take turns, a first round isn't counted, and the number is the median of five.
- **The real path.** What is timed is what a page does when you press its button, with the start of the child process for
  pictures.
- **Not measured:** downloads, recording, live sound and the phone tools. Their speed is that of the network, the graphics chip or
  real time.
- **BloodTray {{version}} isn't released yet.** The released 1.0.0 doesn't have these improvements.
