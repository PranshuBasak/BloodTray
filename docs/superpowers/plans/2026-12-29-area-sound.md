# Area "sound": mixer, microphone, voice changer, recording of speech

Branch `area-sound`, 31 December 2026, Blood 0.0.28. Reference: `src/mixer.rs`, `src/sound.rs`, `src/voice.rs`, `src/narration.rs`.

**The most important first:** no microphone was ever opened, and nothing of another program was changed. What runs on a real voice, and on real programs, was tried with made-up sound and a stand-in only. See "Not tried".

## What works

| Tool | What it does |
|---|---|
| `mixer` | Lists the programs with sound on an output, sets their volume and mute, boosts one to 200 %, and gives it an output of its own. |
| `microphone` | Level and mute of Windows, the boost of the input's amplifier with Windows' level taking off what is too much, more gain than Windows has (only heard when listening), listening to oneself with a noise filter. |
| `voice` | Changes the height and tone of a voice live, with four presets and a noise filter, and plays it on an output, for example a virtual cable. |
| `narration` | Shows how loud the microphone is, chooses a gain from five seconds of speech, records to a 48 kHz WAV with noise filter, low cut and leveler. |

All four ids are in `SOUND_PORTED`.

## Not as in the reference

- **No AI.** The reference removes noise with RNNoise, a trained network. Neither its code nor its weights are on this PC, so the filter is our own arithmetic (`sound/hush.blood`): it takes away what stays the same (fans, hiss, hum), not a door or other voices. The voice changer never was AI in its effects.
- **The w-okada mode is left out**: it sends the voice to a local server whose usual models imitate a real person. The brief rules that out.
- So **the catalogue's title "AI Voice Changer" / "Měnič hlasu s AI" promises too much**. `assets/en.json` and `cs.json` are not of this area; I suggest "Voice Changer" and "Měnič hlasu".
- **No slider "QUANT recordings only"** on the microphone's page: it belongs to the settings of `capture`. The extra gain is kept as `microphone.extra.<device>` (decibels) in `prefs.options`; the area "record" does not read it yet, and the page says that it only counts for listening.
- **An output for each program** is new. The reference has none; the brief asked for it.
- **Double click for 100 %** on a slider is missing. The box takes a number, and Home, End and the arrows work.

## Decisions

- **What stays and what goes.** Up to 100 % the mixer sets Windows' own volume, which stays after quitting, as in the reference and in Windows' mixer. The same holds for a program's output, and for the level and the amplifier of a microphone. A boost is sound that Traylit plays, so it ends with Traylit, also in a crash. Boosting sets the program to 100 % in Windows, and that stays.
- **The limiter of the boost** watches the program and what is added to it together: no sample of the sum is above 0.97 of full scale. The reference only holds the added part below 0.96 and leaves the sum to Windows. The price: a program that is at full scale already gets hardly louder.
- **Threads.** Each stream has a thread of its own in the shim, one Blood thread works on the sound, and the worker asks Windows and writes files. Between them are queues of fixed size and single numbers: no lock, memory or file where the sound is. A test holds the effects to no allocation at all.
- **The microphone is only open** while the user listens, while the voice changer is on, while the page of `narration` is in sight, or while a recording goes on. Listening ends with the page and when the window is hidden. The voice changer and a recording go on, and their pages say so. If one breaks off while another page shows, there is a notification.
- **A recording** is written into a hidden folder of its own in the output folder, and gets its name in `Voice` only once it is whole. If the microphone goes away or the app quits, it is saved. After a crash the next visit to the page saves it.
- **A program's output** is set through `Windows.Media.Internal.AudioPolicyConfig`, which Microsoft does not document (Windows 10 21H2 and later). If it is gone one day, only that button fails.
- The voice changer never chooses the loudspeakers by itself.

## Measured

- Work on a block of 10 ms, release build: boost 0.015 ms, listening 0.083, voice changer 0.123, recording 0.090. In the build of the tests half a millisecond at most.
- Noise filter on made-up speech with hiss: the pauses are 17.6 dB quieter; the tones of the voice stay within -1.5 and +1 dB. It is 10 ms late.
- Voice changer: 220 Hz moved by -9 to +9 half tones comes out within 10 Hz, and unchanged within 1. See "Known problems".
- Real Windows, with this test's own tone 100 dB below full scale, which nobody can hear: it comes back through process loopback exactly as loud as it was played, and quieter once the volume of the test's own session was at 50 %. That session was put back to 100 %. Windows itself remembers such a volume for a program, here the test runner.
- A boosted sound comes 71 ms after the original: the short echo that the page names.
- Listing the programs of this PC takes 36 ms.
- The worker ends within a second when the app quits, and works with one thread for Blood's tasks too.

## Tests

`sound` 35, `core` 88, and `app` with 21 of this area: the worker and the pages against a stand-in for Windows (`app/sound_fake_tests.blood`). Failures tested: a device that goes away while listening, talking, recording or boosting; no device at all; a program that ends, goes silent or is muted; Windows keeping apps from the microphone; an output folder that is a file or goes away; a drive that is too slow; a crash while recording. The real shim was tested with devices that do not exist, all places for lines taken, and handles that are over.

The pages were pictured and looked at in both layouts and both languages, and some in further states.

## Not tried

- **A real microphone**, with any of the tools: level, mute, amplifier, listening, voice changer, recording, choosing a gain. How the noise filter sounds on a real voice nobody has heard.
- **Volume, mute, boost and output of a real other program.** Reading the output was tried, setting it was not.
- VB-CABLE, Bluetooth and USB devices, and unplugging one. Windows' error for that is known from its documentation.
- The way of a take into the Recycle Bin (`traylit.engine.recycle_entry`, as in the library). Only its refusal for a file that has changed was tested.
- The pages by hand in the open window.

## Known problems

- As in the reference, a steady tone through the voice changer trembles a little, as two reading heads take turns. On speech that is less plain.
- A long sung or hummed note is taken for noise after a second or two and gets quieter.
- The limiter counts with the original and the added sound at the same moment, but the added one is 71 ms late. Where both peaks meet by chance, Windows' own limiter has to help.
- On a PC that is very busy a stream can have gaps. The loopback test saw some while other agents were building, with a thread of the test's own that has no priority; Traylit's own threads ask Windows for the one of sound ("Pro Audio"). It was not measured whether that is enough. The test now looks for the loudest 50 ms, so that such a gap does not fail it.
- While dragging, a slider is a few hundred milliseconds ahead of what other mixers show.

## Outside the area

- `app/main.blood`: what `main` provides (`SoundNative`, `SoundSys.Live`), and one line that fills the pictures of these pages. `files` and `desk` have a line in the same place: all of them stay.
- `core/catalog.blood`: `SOUND_PORTED`.
- `area_news` and `show` in `main.blood` still name `SoundSys` among their needs, which `sound_turn` no longer uses. `blood lint app` gives one advice for it; I left it so that the merge stays easy.

## The sound after a screenshot (`cues.rs`), for the area "desk"

The area "record" has built the three cues already: `traylit.record.Studio.cue(.Saved, volume)`, or right from the shim `traylit.record.RecordSys.cue(2, volume, 0)`; volume in per cent, setting `capture.cue_volume` (as its worktree stands on 31 December, not yet merged). A second copy here would only be twice the same. After the merge `desk` can call that one.

## Helper programs

None is fetched. The page of the voice changer names VB-CABLE by VB-Audio (`vb-audio.com/Cable`, donationware), says that Traylit neither contains nor installs it, and opens nothing.

## For the README

- App mixer: a volume for each program, up to 200 % with a limiter, and an output for each.
- Microphone: level, boost and listening to yourself, with a noise filter.
- Voice changer: deeper, brighter or higher, live. For Discord and games you need the virtual cable VB-CABLE.
- Record voice: a gain chosen for you, noise filter, low cut and leveler, saved as WAV.

## For the privacy page

These four tools send nothing. The microphone is open only while you listen to yourself, while the voice changer is on, while the page "Record Voice" is in sight, or while a recording goes on. Only a recording is written to the drive, into your output folder.
