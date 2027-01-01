# Speed test

Runs BloodTray and [QUANT](https://github.com/noqter/QUANT) at the same jobs, with the same files, on your PC.
The results that are on the website and in [docs/performance.md](../docs/performance.md) come from here:
[results.json](results.json) for the tools, [app-results.json](app-results.json) for the programs themselves and
[sizes.json](sizes.json) for their size.

## What is timed

The call that the page of a tool makes when you press its button, until the result has its name. In QUANT that is
`engine::process_many`, in BloodTray `bloodtray.engine.process`. For texts it is `transform` in both, for the disk
map the scan and for duplicates the search.

- BloodTray's pictures are made in a child process, as in the app. The start of that process is counted.
- Both use the ffmpeg on `PATH`.
- QUANT is built from its source with its own release profile. [side_by_side.rs](quant/side_by_side.rs) is added to a
  copy of it and calls its functions; nothing else in the Rust code is changed.
- The programs take turns, and who goes first changes. One run of each comes before and isn't counted, as Windows
  Defender looks through a new file when it is first opened. The number is the median of five rounds.
- For texts the results are compared: they are the same, byte by byte.

## Do it yourself

You need what [docs/build.md](../docs/build.md) lists, and also Node.js 22, Rust and ffmpeg. From the project folder:

```powershell
git clone --depth 1 -b v1.27.0 https://github.com/noqter/QUANT.git ..\quant
bash bench/quant/prepare.sh ../quant ../quant-timed
cd ..\quant-timed
$env:CC = "clang-cl"; $env:CXX = "clang-cl"
..\BloodTray\tools\b.cmd cargo build --release --bin QUANT
cd ..\BloodTray

tools\build.cmd
bench\build.cmd
$env:QUANT_BENCH = "$(Resolve-Path ..\quant-timed\target\release\QUANT.exe)"
node bench/run.mjs --rounds 5
```

Clang is only for QUANT's C++, which isn't timed: the compiler of Visual Studio 2019 crashes on it. With Visual
Studio 2022 you don't need these two variables.

`--only text,job/blur` runs a part, and `--out file.json` writes the results somewhere else. `node bench/data.mjs` makes
the test files alone, in `out\bench-data`.

The programs themselves, with a QUANT from its release page unpacked somewhere:

```powershell
powershell -ExecutionPolicy Bypass -File bench\app.ps1 -Quant C:\path\to\QUANT
```

It opens and closes both a few times. QUANT gets a settings folder of its own, with its clips switched off, as it would
otherwise record the screen from the first start on. BloodTray uses its usual settings.

Where the time goes inside a picture tool:

```powershell
out\bench\bench.exe stages blur 5 C:\path\to\photo.jpg x 5 x
```

After a new measurement, `npm run sync-bench` in `site` takes the numbers over into the website.

## What to be careful with

- One PC is one PC. This one has a mobile processor with two fast and eight slow cores.
- Below about 5 % difference the two are even. That is how much one run differs from the next.
- A plugged-in laptop is faster than one on battery, and a warm one slower than a cool one.
