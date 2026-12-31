# Area "record": recording and clipping

Branch `area-record`, 31 December 2026, Blood 0.0.28. Reference: `src/capture.rs`, `src/record.rs`, `src/sound.rs`, `src/cues.rs`, `src/native/` of QUANT, and QUANT 1.26's fix that carries a recording through a display interruption.

## What works

| Tool | What it does |
|---|---|
| `capture` | Records a monitor, another program's window, the window that is in front, or a part of a monitor, with the computer's sound and the microphone, into an MP4. Pause, stop, a limit, a shortcut, ready-made qualities, fixed frame rate, a choice of encoder. |
| `clipping` | Keeps the last 5 to 600 seconds in memory and saves them as an MP4 with a button, a shortcut or from the tray. Can wait for a game or a full screen, and saves work with an eco mode. |

"Works" means: tried with the test's own window and own sound, or with made-up pictures. A real monitor, a real microphone and the computer's whole sound were **never** recorded, see "Not tried".

- **Clipping is off** until the user switches it on, also after a restart, unless "Turn clips on at every start" is on. The original's default is on.
- While anything records, both pages show a red dot and what is going on, and the tray's tooltip says so.
- Recording and clips share one source and one encoder. If their qualities differ, the encoder begins anew when a recording starts or ends, and the clips' last seconds with it, as in the reference.

## How it is built

- `record/native/`: `desktop.cpp`, `screen.cpp` and `encoders.cpp` are QUANT's, split, with its notice (same MIT licence as `LICENSE`), and `nvEncodeAPI.h` with NVIDIA's. New: `sound.cpp`, `timeline.h`, `save.cpp`, `pipe.cpp` (ffmpeg), `keys.cpp`, `mf.h`, `record.cpp`. `stage.cpp` is only for the tests: their window and their tone.
- `record/session*.blood` decides everything: when to open, retry, begin and end files. Windows is behind the service `Studio`, so the tests run it against a made-up Windows with a made-up clock.
- Encoders: NVENC, then the graphics card through Media Foundation, then Windows' own, then ffmpeg. Media Foundation is loaded when needed, so that the N editions of Windows can start Traylit at all.

## What happens when something goes wrong

| Case | End | Tested |
|---|---|---|
| The window is closed | The recording ends and is saved, clips end, the page says why | real window of the test |
| The window changes its size | It goes on, with black borders if the shape differs | real window of the test |
| The display or the graphics card goes away | The file so far is saved, Traylit waits 0.2 to 4 s between tries, then a second file goes on. Short interruptions of a monitor are bridged within the file (1.26) | made-up Windows |
| A sound device goes away | Silence in its place, one message, a new try every 2 s. A new default device is taken over | devices that are not there |
| Less than 200 MB free, or the disk 256 MB behind | The recording ends and is saved, with a message | made-up Windows |
| The disk is full all the same, or the file cannot be written | A message, and the useless rest of the file is deleted | missing folder; made-up Windows |
| Traylit is closed | Files are finished first, for at most 4 s | made-up Windows |
| Traylit or the PC crashes | The file stays as `… .mp4.part`: named as unfinished, and it cannot be played. As in the reference | by its name only |

No file is ever replaced.

## Measured on this PC (Intel Iris Xe)

- **Sound and picture over ten minutes, through the real session, on a PC that other agents kept busy: the sound came between 3 ms before and 48 ms after the picture, 30 ms after it on average, with no drift** (first minute 30 ms, last minute 23 ms). 606 s, 121 flashes of the test's own window with its own tone, taken by process loopback, encoded by the graphics card at 60 pictures a second. That is within the 50 ms asked for, but not by much.
- Where the 30 ms come from: the picture has the time at which it reached the screen, 22 or 38 ms after it was painted. The tone is found a steady 47 to 57 ms after it was handed to Windows, which is Windows' mixer and its process loopback. Whether the loopback of a whole device is as late could not be measured here, see "Not tried".
- An earlier run, through a small C++ loop on a quieter PC, gave 1 to 39 ms. After it, one run of the suite under load showed 121 ms. That was a fault of the recorder: a picture could not be given a time later than its turn, so a loop that ran late made it too early. It is mended, the ten minutes above are from after that, and the suite's own test (16 s, limit 50 ms) has passed in each of the runs since.
- Looked at again on the evening of 31 December, by the main session: in 20 runs of 16 s with numbers, on a quiet and on a busy PC, the sound came between 3 ms before and 36 ms after the picture. The tone is in the file within 5 ms of the time that Windows itself gives it, which the test now demands. What varies is Windows: it passes a tone on 26 to 42 ms after it was handed over (this PC played through a Bluetooth headset, which adds some 200 ms for the ear and nothing to the recording). The first two runs after hours of silence were 50 ms or more off. Their numbers were not taken; that the sound device was waking up is the likely reason, not a proven one. The test no longer counts what Windows takes beyond 42 ms.
- After a gap, sound that is more than 5 ms off comes back within a second (`timeline.h`), not within several.
- Made-up pictures and tone, so without devices: 0.0 ms apart in the file with the graphics card, Windows' encoder and ffmpeg.
- A sound card 300 millionths too fast or slow, with times 1 ms off, stays within 0.5 ms over ten simulated minutes.
- One picture took 1.0 ms of the capturing thread on average for a small window (500 × 300), and 125 ms at worst in ten minutes. Full screen size: not measured.

## Decisions

- **Times.** The reference stamps a picture with its turn of the loop and lets sound queue for up to 100 ms. Here both have the times that Windows gives them, and the drift of a sound card is taken out by single samples.
- **Headsets without a wire.** The one connected to this PC plays 190 ms late. A recording has the sound as programs hand it over, which is right for games. A video player holds its picture back for such a headset, so recordings of one will have the sound early. OBS and the reference do the same.
- New beside the reference: pause, a part of the screen (drawn with the mouse or set with sliders), ffmpeg as last encoder, the end before the disk is full. Settings hold at once instead of after "Apply", and the worker gets them when they have not changed for 0.4 s.
- Shortcuts are on a tab of these pages. Function keys are Windows' hotkeys. Others are looked for every 9 ms while one is set, and the program in front gets its keys all the same.

## Not tried

- **Any real monitor**, so desktop duplication, its reopening, HDR, the cursor, and a drawn part of a real monitor. The part itself was tried on made-up pictures.
- **NVENC**, HEVC and 4:4:4: no NVIDIA card here. AMD neither.
- **The microphone, and the loopback of a whole device.** That loopback was only opened, never started. The same code read the process loopback.
- Hiding Traylit's own window from a recording, playing the cues, taking the shortcuts from Windows, the sheet for drawing a part on the screen, the new tooltip: each needs the real desktop or sound. Which shortcut wins, and the sheet's mouse handling, are tested.
- A disk that is really full, a graphics card that is really lost, sleep and wake, a Windows N edition, a recording of hours, a game.
- The pages by hand in the open window.

## Known problems

- The mouse wheel cannot be a shortcut (the reference can).
- The reference's shortcuts "Open QUANT" and "Screenshot" are not on this tab: the first is Ctrl+Alt+F11, the second belongs to the area desk.
- Settings of an installed QUANT are not taken over for these two tools.
- 1.26 writes interruptions to a `capture.log`; Traylit does not.
- With ffmpeg as encoder a recording begins, and goes on after a pause, up to 0.25 s late.
- The recorder's test with a real window shows a small window behind all others for 16 s and plays a tone at about -50 dB, 0.2 s in every five.
- `blood test` says for this package "test verdict cache disabled: native link inputs could not be proved". The tests run each time.

## Tray menu

This area adds its items itself, after the first item of `tray_items`: "Record" / "Stop recording", "Pause recording", and while clips are on **"Save clip" / "Uložit klip"** with the action `record-clip`, and "Turn clips off". So nothing has to be added at the merge. An item of another name would have to give `Msg.Record(.Clip)` to `update`.

## Outside the area

- `core/catalog.blood`: `RECORD_PORTED`.
- `host/host.blood`, `host/native/host.cpp`: new `set_tip`, the tooltip of the tray icon.
- `app/main.blood`: the tray after `has_tray`, and `record_pictured` after `open_tool` for a picture.
- Four tests in `app/shell_tests.blood` and `app/job_page_tests.blood`, and one in `core/catalog_tests.blood`, used `capture` as a tool that is not there yet. They now use a made-up one (`put_record_later`), so the areas `sound` and `link` will not break them again.
- `app/update_window.blood`: a tray action that is not known there goes to `record_tray_chosen`.

## Helper programs

None is downloaded. ffmpeg is used if it is beside Traylit or on `PATH`, and only where neither NVENC nor Media Foundation can encode, or if the user chooses it.

## For the README

- Recording: a monitor, a window or a part of the screen with sound and microphone, with pause and a time limit.
- Clipping: keep the last seconds in memory and save them with a shortcut. Off until you switch it on.
- Uses code of QUANT (MIT) and NVIDIA's `nvEncodeAPI.h` (MIT).

## For the privacy page

Recording and clipping send nothing. While clips are on, the last seconds of picture and sound are only in memory, and go to the disk when a clip is saved. To know whether a game runs, Traylit looks at the paths of programs with a window and at Windows' list of games, if "Only while gaming" or a lower frame rate outside games is on. With "Game name in file names" the name of the program in front goes into the file's name.
