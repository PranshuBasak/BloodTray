# All 103 tools

What each tool is for, how it works inside, and where its code is. The pictures show the page of the tool.

This file is written by `node docs/make-tools.mjs`. Change [how.json](../site/content/how.json) instead.

- **Images** (19): [Color Finder](#finder) · [Photo palette](#palette) · [Image info](#imageinfo) · [Color contrast](#contrast) · [Color shades](#shades) · [Gradient maker](#gradient) · [Rotate image](#rotate) · [Remove background](#cutout) · [Convert image](#convert) · [Resize image](#resize) · [Crop image](#crop) · [Photo filters](#effects) · [Blur image](#blur) · [JPEG compression](#jpeg) · [Pixelate](#pixel) · [Sharpen](#sharpen) · [Round avatar](#avatar) · [White border](#border) · [Screenshot](#screenshot)
- **Video and screen** (29): [Recording](#capture) · [YouTube → MP4](#ytvideo) · [YouTube → MP3](#ytaudio) · [TikTok → MP4](#tiktokvideo) · [TikTok → MP3](#tiktokaudio) · [Twitch → MP4](#twitchvideo) · [Twitch → MP3](#twitchaudio) · [Kick → MP4](#kickvideo) · [Kick → MP3](#kickaudio) · [Video frame](#frame) · [Video to GIF](#gif) · [Mute video](#mute) · [Compress video](#compress) · [Video speed](#speed) · [Frame rate](#fps) · [Video size](#vsize) · [Rotate video](#turn) · [Video crop](#vcrop) · [Loop video](#repeat) · [Convert to MP4](#mp4) · [Clipping](#clipping) · [Virtual Camera](#wificam) · [Instagram → MP4](#instagramvideo) · [Instagram → MP3](#instagramaudio) · [Fit](#fit) · [Reframe](#reframe) · [Streamable → MP4](#streamablevideo) · [Dailymotion → MP4](#dailymotionvideo) · [X (Twitter) → MP4](#twittervideo)
- **Audio and voice** (19): [Audio volume](#volume) · [Extract audio](#extract) · [Normalize audio](#normalize) · [Reduce noise](#denoise) · [Mono audio](#mono) · [Audio speed](#tempo) · [Bass boost](#bass) · [Fade in](#fade) · [Shorten pauses](#silence) · [App mixer](#mixer) · [Microphone](#microphone) · [Voice Changer](#voice) · [Virtual Microphone](#wifimic) · [Wi-Fi Speaker](#speaker) · [Record Voice](#narration) · [Voice Split](#voicesplit) · [Streamable → MP3](#streamableaudio) · [Dailymotion → MP3](#dailymotionaudio) · [X (Twitter) → MP3](#twitteraudio)
- **Utilities** (24): [Auto clicker](#clicker) · [Mega Converter](#mega) · [Create QR code](#qr) · [Password maker](#password) · [UUID generator](#uuid) · [Color picker](#color) · [Unix time](#epoch) · [Data size](#units) · [Percentages](#percent) · [Display colour](#display) · [Phone transfer](#phone) · [File link](#filelink) · [Auto Sorter](#sorter) · [Remote Touchpad](#touchpad) · [Virtual Display](#second) · [Disk map](#disk) · [Uninstaller](#uninstall) · [Duplicate](#duplicate) · [Restore](#restore) · [Limiter](#limiter) · [Internet speed](#netcheck) · [Documents & PDF](#paper) · [Symbol library](#symbols) · [Anti screen share](#antiscreenshare)
- **Text** (9): [Word count](#count) · [Letter case](#case) · [Clean lines](#lines) · [JSON formatter](#json) · [Base64](#b64) · [URL encoding](#urlencode) · [Universal Clipboard](#clipboard) · [Live OCR](#ocr) · [Live Translator](#translate)
- **Time** (3): [Stopwatch](#watch) · [Countdown](#countdown) · [Random picker](#draw)

## Images

<a id="finder"></a>

### Color Finder

Open a photo, zoom in and click a pixel to copy its colour. The arrow keys go on pixel by pixel.

**How it works.** Only the part that shows is drawn, at the size of your screen: every dot asks which pixel it lies in. Up close there are lines between the pixels.

Code: [pictures/look.blood](../pictures/look.blood), [app/draw_photo.blood](../app/draw_photo.blood) · [Picture](../site/public/shots/finder.webp)

<a id="palette"></a>

### Photo palette

Open a photo and copy its main colours.

**How it works.** All colours are sorted into 512 boxes, eight steps each for red, green and blue. The fullest boxes are the main colours.

Code: [pictures/look.blood](../pictures/look.blood) · [Picture](../site/public/shots/palette.webp)

<a id="imageinfo"></a>

### Image info

Open a photo to see its size in pixels and its aspect ratio.

**How it works.** The picture is decoded as for the other tools, turned the way the camera held it.

Code: [pictures/read.blood](../pictures/read.blood) · [Picture](../site/public/shots/imageinfo.webp)

<a id="contrast"></a>

### Color contrast

Choose a text colour and a background and see whether people can read it.

**How it works.** The formula is the one of the web's accessibility rules (WCAG): how bright each colour is to the eye, and how far the two are apart. AA and AAA are fixed limits on that number.

Code: [core/color.blood](../core/color.blood) · [Picture](../site/public/shots/contrast.webp)

<a id="shades"></a>

### Color shades

Choose a colour and copy any of its lighter and darker shades.

**How it works.** The colour is mixed with white and black in fixed steps.

Code: [core/color.blood](../core/color.blood) · [Picture](../site/public/shots/shades.webp)

<a id="gradient"></a>

### Gradient maker

Choose two colours and an angle, and copy the finished CSS.

**How it works.** The preview is drawn by the window library, and the CSS line is put together from the same three values.

Code: [core/color.blood](../core/color.blood), [app/draw_color.blood](../app/draw_color.blood) · [Picture](../site/public/shots/gradient.webp)

<a id="rotate"></a>

### Rotate image

Turn a photo by 90° or 180°, or mirror it.

**How it works.** Only the order of the pixels changes. It is done in small squares, so that the processor finds the next pixel in its cache, and several rows at a time on all processors.

Code: [pictures/filters.blood](../pictures/filters.blood), [pictures/read.blood](../pictures/read.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/rotate.webp)

<a id="cutout"></a>

### Remove background

Open a photo with one clear subject. The background becomes see-through.

**How it works.** A small network called U-2-Net looks at a copy of 320 by 320 pixels and says for each place how much it belongs to the subject. That map, made large again, becomes the transparency. It runs on your PC.

Code: [engine/cutout.blood](../engine/cutout.blood), [vision/native/onnx.cpp](../vision/native/onnx.cpp) · [Picture](../site/public/shots/cutout.webp)

<a id="convert"></a>

### Convert image

Turn a photo into JPG, PNG or WebP.

**How it works.** The picture is decoded and written anew. PNG and WebP lose nothing.

Code: [pictures/save.blood](../pictures/save.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/convert.webp)

<a id="resize"></a>

### Resize image

Make a photo smaller. Its shape stays, and it is never made larger.

**How it works.** Each new pixel is a weighted mixture of the old ones around it (Lanczos), which keeps edges sharp.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/resize.webp)

<a id="crop"></a>

### Crop image

Cut the middle of a photo to a square, 16:9, 9:16 or 4:5.

**How it works.** The rows of the middle are copied as they are.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/crop.webp)

<a id="effects"></a>

### Photo filters

Make a photo gray, warm or negative.

**How it works.** Eight pixels are worked on at once, in pieces that the processors share. Warm is a turn of the colours by 12 degrees and a little more contrast.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/effects.webp)

<a id="blur"></a>

### Blur image

Soften a photo, a little or a lot.

**How it works.** A Gauss filter: every pixel becomes a mixture of its neighbours. It is done sideways first and then downwards, which gives the same picture with far less work.

Code: [pictures/filters.blood](../pictures/filters.blood), [pictures/blur.blood](../pictures/blur.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/blur.webp)

<a id="jpeg"></a>

### JPEG compression

Save a photo as a smaller JPEG and choose the quality.

**How it works.** JPEG keeps what the eye notices and drops the rest. What is see-through becomes white, as JPEG has nothing else for it.

Code: [pictures/save.blood](../pictures/save.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/jpeg.webp)

<a id="pixel"></a>

### Pixelate

Hide something behind blocks of 6, 12 or 24 pixels.

**How it works.** The photo is made very small and then large again without smoothing.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/pixel.webp)

<a id="sharpen"></a>

### Sharpen

Bring out details in a photo that is a little soft.

**How it works.** The photo is blurred, and what the blur took away is added once more. Differences too small to matter are left alone, so that grain isn't sharpened.

Code: [pictures/filters.blood](../pictures/filters.blood), [pictures/blur.blood](../pictures/blur.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/sharpen.webp)

<a id="avatar"></a>

### Round avatar

Make a round picture for a profile.

**How it works.** The middle is cut out and made smaller, and the edge of the circle fades within one pixel.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/avatar.webp)

<a id="border"></a>

### White border

Put a white margin around a photo.

**How it works.** Opaque pixels are copied eight at a time, and see-through ones are mixed with white.

Code: [pictures/filters.blood](../pictures/filters.blood), [engine/work.blood](../engine/work.blood) · [Picture](../site/public/shots/border.webp)

<a id="screenshot"></a>

### Screenshot

Take an area, a window, the whole screen or the colour of a dot, also with a shortcut.

**How it works.** The screen is frozen as a picture first, and you choose in that. So menus and films hold still.

Code: [app/desk_shot.blood](../app/desk_shot.blood), [desk/native/picker.cpp](../desk/native/picker.cpp) · [Picture](../site/public/shots/screenshot.webp)

## Video and screen

<a id="capture"></a>

### Recording

Record a screen, a window or an area, with the sound of the PC and the microphone.

**How it works.** Windows hands over each picture on the graphics chip, and the chip encodes it there. Picture and sound both carry the time that Windows gave them, which keeps them together.

Code: [record/session.blood](../record/session.blood), [record/native/screen.cpp](../record/native/screen.cpp), [record/native/encoders.cpp](../record/native/encoders.cpp) · [Picture](../site/public/shots/capture.webp)

<a id="ytvideo"></a>

### YouTube → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/ytvideo.webp)

<a id="ytaudio"></a>

### YouTube → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/ytaudio.webp)

<a id="tiktokvideo"></a>

### TikTok → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/tiktokvideo.webp)

<a id="tiktokaudio"></a>

### TikTok → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/tiktokaudio.webp)

<a id="twitchvideo"></a>

### Twitch → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/twitchvideo.webp)

<a id="twitchaudio"></a>

### Twitch → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/twitchaudio.webp)

<a id="kickvideo"></a>

### Kick → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/kickvideo.webp)

<a id="kickaudio"></a>

### Kick → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/kickaudio.webp)

<a id="frame"></a>

### Video frame

Pick a time and save that picture of the video as a PNG.

**How it works.** ffmpeg jumps to the key frame before that time and decodes from there, which is why it is quick in long videos too.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/frame.webp)

<a id="gif"></a>

### Video to GIF

Turn the first 3, 5 or 10 seconds into a GIF.

**How it works.** ffmpeg looks through the scene for the best 256 colours first and then draws it with them. Only the seconds that are wanted are read.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/gif.webp)

<a id="mute"></a>

### Mute video

Take the sound out of a video.

**How it works.** The picture is encoded anew at a high quality, without the sound.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/mute.webp)

<a id="compress"></a>

### Compress video

Make a video smaller. Start with Medium.

**How it works.** x264 gets a target for quality (CRF 23, 28 or 33) and spends as few bits as that takes.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/compress.webp)

<a id="speed"></a>

### Video speed

Play a video slower or faster. The voices keep their pitch.

**How it works.** The time of each picture is divided by the speed, and the sound is stretched without changing its height.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/speed.webp)

<a id="fps"></a>

### Frame rate

Give a video 24, 30, 50 or 60 pictures a second.

**How it works.** Pictures are repeated or left out so that they come evenly.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/fps.webp)

<a id="vsize"></a>

### Video size

Choose the height in pixels. The width follows.

**How it works.** ffmpeg scales each picture and keeps both sides even, as H.264 wants it.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/vsize.webp)

<a id="turn"></a>

### Rotate video

Rotate or mirror a video.

**How it works.** Each picture is turned and encoded anew, so that every player shows it the right way.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/turn.webp)

<a id="vcrop"></a>

### Video crop

Cut the middle of a video to a shape.

**How it works.** The largest piece of that shape is taken from the middle of each picture.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/vcrop.webp)

<a id="repeat"></a>

### Loop video

Play a video 2, 3 or 5 times in one file.

**How it works.** ffmpeg reads the source again and again and encodes it as one video.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/repeat.webp)

<a id="mp4"></a>

### Convert to MP4

Turn nearly any video into an MP4 that plays everywhere.

**How it works.** H.264 for the picture and AAC for the sound, with the index at the front so that it starts at once on the web.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/mp4.webp)

<a id="clipping"></a>

### Clipping

Keep the last 5 to 600 seconds in memory and save them when something great happened. It is off until you switch it on.

**How it works.** The encoded pictures wait in a ring in memory. Saving writes them into an MP4 without encoding again, so it takes a moment and not minutes.

Code: [record/ring.blood](../record/ring.blood), [record/session_files.blood](../record/session_files.blood) · [Picture](../site/public/shots/clipping.webp)

<a id="wificam"></a>

### Virtual Camera

Use the phone as a webcam in OBS Studio.

**How it works.** The phone sends pictures, and BloodTray offers them at an address that only this PC can reach.

Code: [link/session.blood](../link/session.blood), [assets/bridge.cjs](../assets/bridge.cjs) · [Picture](../site/public/shots/wificam.webp)

<a id="instagramvideo"></a>

### Instagram → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/instagramvideo.webp)

<a id="instagramaudio"></a>

### Instagram → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/instagramaudio.webp)

<a id="fit"></a>

### Fit

Type a limit in megabytes, for example 10 for Discord. The video will be under it.

**How it works.** The length and the limit give the bits per second. ffmpeg goes through the video twice, first to see where it is difficult. If the file is still too large it tries again with less, three times at most.

Code: [engine/video.blood](../engine/video.blood) · [Picture](../site/public/shots/fit.webp)

<a id="reframe"></a>

### Reframe

Make a wide video upright for Reels and Shorts.

**How it works.** For the automatic way BloodTray looks at two tiny gray pictures a second and finds where something moves. The frame follows that calmly.

Code: [engine/video.blood](../engine/video.blood) · [Picture](../site/public/shots/reframe.webp)

<a id="streamablevideo"></a>

### Streamable → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/streamablevideo.webp)

<a id="dailymotionvideo"></a>

### Dailymotion → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/dailymotionvideo.webp)

<a id="twittervideo"></a>

### X (Twitter) → MP4

Paste the link of one public video that you may save, and choose the quality.

**How it works.** The address is taken apart, checked and put together anew. yt-dlp then finds and fetches the video, and ffmpeg joins picture and sound. No cookies and no settings of your browsers are read.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/twittervideo.webp)

## Audio and voice

<a id="volume"></a>

### Audio volume

Make sound louder or quieter, from 1 to 400 %.

**How it works.** The samples are multiplied, and a limiter keeps the peaks below full scale.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/volume.webp)

<a id="extract"></a>

### Extract audio

Save the sound of a video as MP3, WAV or FLAC.

**How it works.** The first sound track is taken. WAV and FLAC lose nothing.

Code: [engine/argv.blood](../engine/argv.blood), [engine/job.blood](../engine/job.blood) · [Picture](../site/public/shots/extract.webp)

<a id="normalize"></a>

### Normalize audio

Give a recording an even, usual loudness. −16 suits speech.

**How it works.** The loudness is measured as people hear it (LUFS) and evened out while the file is read.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/normalize.webp)

<a id="denoise"></a>

### Reduce noise

Take away steady noise such as hiss and fans.

**How it works.** ffmpeg takes the sound apart into tones and turns down those that are only noise.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/denoise.webp)

<a id="mono"></a>

### Mono audio

Mix both channels, or keep the left or the right one.

**How it works.** One filter, chosen by the button.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/mono.webp)

<a id="tempo"></a>

### Audio speed

Play sound slower or faster at the same pitch.

**How it works.** The sound is cut into short pieces that overlap more or less.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/tempo.webp)

<a id="bass"></a>

### Bass boost

Raise the low tones by 3, 6 or 9 dB.

**How it works.** A shelf filter below 100 Hz, and a limiter after it so that nothing clips.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/bass.webp)

<a id="fade"></a>

### Fade in

Let the sound come in softly over 1, 2 or 5 seconds.

**How it works.** The volume rises from nothing over that time.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/fade.webp)

<a id="silence"></a>

### Shorten pauses

Cut pauses longer than 0.7 seconds.

**How it works.** What stays below a level for that long goes, but for a short rest that keeps the speech natural.

Code: [engine/argv.blood](../engine/argv.blood), [engine/run.blood](../engine/run.blood) · [Picture](../site/public/shots/silence.webp)

<a id="mixer"></a>

### App mixer

Set the volume of each program, up to 200 %, and give it an output of its own.

**How it works.** Up to 100 % it is the volume of Windows. Above it, BloodTray listens to the program and plays the missing part beside it, with a limiter over both.

Code: [sound/mixer.blood](../sound/mixer.blood), [sound/lines.blood](../sound/lines.blood) · [Picture](../site/public/shots/mixer.webp)

<a id="microphone"></a>

### Microphone

Set the level and the boost of the microphone and listen to yourself.

**How it works.** The amplifier of the input has coarse steps. BloodTray takes the next larger one and has Windows take off what is too much.

Code: [sound/gain.blood](../sound/gain.blood) · [Picture](../site/public/shots/microphone.webp)

<a id="voice"></a>

### Voice Changer

Change the height and the tone of your voice live. For other programs you need a virtual cable such as VB-CABLE.

**How it works.** Two reading heads run over a short tape of your voice at another speed and take turns. All of it happens in blocks of 10 ms, without asking for memory once.

Code: [sound/effects.blood](../sound/effects.blood), [sound/lines.blood](../sound/lines.blood) · [Picture](../site/public/shots/voice.webp)

<a id="wifimic"></a>

### Virtual Microphone

Use the phone as a microphone. For other programs you need VB-CABLE.

**How it works.** The phone's browser sends its sound to the PC in small pieces, and BloodTray plays them on the output you chose.

Code: [link/session.blood](../link/session.blood), [link/native/stream.cpp](../link/native/stream.cpp) · [Picture](../site/public/shots/wifimic.webp)

<a id="speaker"></a>

### Wi-Fi Speaker

Hear the sound of the PC on the phone.

**How it works.** BloodTray records what the PC plays and sends it over your network.

Code: [link/session.blood](../link/session.blood), [link/native/stream.cpp](../link/native/stream.cpp) · [Picture](../site/public/shots/speaker.webp)

<a id="narration"></a>

### Record Voice

Set up your microphone in five seconds and record speech, with noise filter and leveler.

**How it works.** BloodTray measures how loud you speak and chooses the gain. The noise filter learns each tone's strength while nobody speaks and turns those down.

Code: [sound/take.blood](../sound/take.blood), [sound/hush.blood](../sound/hush.blood) · [Picture](../site/public/shots/narration.webp)

<a id="voicesplit"></a>

### Voice Split

Split a song or a recording into voice and background. The models (49 MB) are fetched once, after you agree.

**How it works.** Two small Spleeter networks look at the sound as a picture of time and pitch and say for each spot how much is voice. The sound is shared out by that, on your PC.

Code: [engine/split.blood](../engine/split.blood), [vision/native/onnx.cpp](../vision/native/onnx.cpp) · [Picture](../site/public/shots/voicesplit.webp)

<a id="streamableaudio"></a>

### Streamable → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/streamableaudio.webp)

<a id="dailymotionaudio"></a>

### Dailymotion → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/dailymotionaudio.webp)

<a id="twitteraudio"></a>

### X (Twitter) → MP3

Paste the link of a public video that you may save, and get its sound as an MP3.

**How it works.** As for the video, but only the sound is fetched where the platform offers it alone. ffmpeg turns it into an MP3.

Code: [engine/address.blood](../engine/address.blood), [engine/download.blood](../engine/download.blood) · [Picture](../site/public/shots/twitteraudio.webp)

## Utilities

<a id="clicker"></a>

### Auto clicker

Choose points, order and delay, and let the PC click. Its key and Esc stop it.

**How it works.** A thread of its own counts down and clicks through Windows' SendInput. It looks for the stop key at least every 25 ms, also during long delays.

Code: [desk/click.blood](../desk/click.blood) · [Picture](../site/public/shots/clicker.webp)

<a id="mega"></a>

### Mega Converter

Drop files and choose one of 34 formats. Many files at once are fine.

**How it works.** A table says for each format which codecs and settings ffmpeg gets. Files that can't become a format are not offered it.

Code: [engine/mega.blood](../engine/mega.blood) · [Picture](../site/public/shots/mega.webp)

<a id="qr"></a>

### Create QR code

Type a link or a text and get a QR code as a PNG.

**How it works.** The code is made from scratch: the text as bits, spare words that repair up to 15 % damage, and the one of eight patterns that is easiest to scan.

Code: [pictures/qr.blood](../pictures/qr.blood) · [Picture](../site/public/shots/qr.webp)

<a id="password"></a>

### Password maker

Choose a length and whether symbols are allowed.

**How it works.** Each letter is drawn with random numbers of Windows made for secrets. Letters that look alike, such as l and 1, are left out.

Code: [core/live.blood](../core/live.blood) · [Picture](../site/public/shots/password.webp)

<a id="uuid"></a>

### UUID generator

Choose how many you need and copy them.

**How it works.** Version 4 identifiers: 122 random bits from Windows each.

Code: [core/live.blood](../core/live.blood) · [Picture](../site/public/shots/uuid.webp)

<a id="color"></a>

### Color picker

Pick a colour or type it as HEX or RGB, and copy either.

**How it works.** One small parser reads the usual notations. The picker works in hue, saturation and brightness, and the result is written back as HEX and RGB.

Code: [core/color.blood](../core/color.blood), [app/draw_color.blood](../app/draw_color.blood) · [Picture](../site/public/shots/color.webp)

<a id="epoch"></a>

### Unix time

Type a timestamp or a date and see the other one.

**How it works.** A number with more than ten digits is taken as milliseconds. The local time comes from the time zone of Windows.

Code: [core/live.blood](../core/live.blood) · [Picture](../site/public/shots/epoch.webp)

<a id="units"></a>

### Data size

Type a size and see it in B, KB, MB, GB and TB.

**How it works.** Steps of 1000, as disks are sold. Numbers are written as the shortest decimal that means the same.

Code: [core/text.blood](../core/text.blood), [core/number.blood](../core/number.blood) · [Picture](../site/public/shots/units.webp)

<a id="percent"></a>

### Percentages

Type a price and a per cent and see the discount and the increase.

**How it works.** Plain arithmetic, written with the same shortest decimals.

Code: [core/text.blood](../core/text.blood) · [Picture](../site/public/shots/percent.webp)

<a id="display"></a>

### Display colour

Bring out dark places in games and save a profile for each. Ctrl+Alt+F12 puts everything back.

**How it works.** The sliders become a curve of 256 steps for each colour, which Windows gives to the graphics chip. A second small process watches and puts the screen back whatever happens to BloodTray.

Code: [desk/color.blood](../desk/color.blood), [desk/display.blood](../desk/display.blood) · [Picture](../site/public/shots/display.webp)

<a id="phone"></a>

### Phone transfer

Send files and text between PC and phone. Scan the code, compare six digits, allow.

**How it works.** The phone needs no app, only its browser. Files wait under a number until they are whole, and only then get a name that BloodTray has checked.

Code: [link/session.blood](../link/session.blood), [engine/receive.blood](../engine/receive.blood) · [Picture](../site/public/shots/phone.webp)

<a id="filelink"></a>

### File link

Send one file to somebody elsewhere by a link that works once, for half an hour.

**How it works.** The relay ppng.io passes the file on while both are connected. It keeps nothing, but it can see what goes through, and the page says so.

Code: [link/relay.blood](../link/relay.blood), [assets/send.cjs](../assets/send.cjs) · [Picture](../site/public/shots/filelink.webp)

<a id="sorter"></a>

### Auto Sorter

Tidy the desktop or any folder by rules. You see first where each file would go, and can take it back later.

**How it works.** Before anything moves, a list of all moves is written to the disk. That is what makes taking back possible, even after a crash. No file is ever replaced.

Code: [files/sort.blood](../files/sort.blood), [files/rules.blood](../files/rules.blood) · [Picture](../site/public/shots/sorter.webp)

<a id="touchpad"></a>

### Remote Touchpad

Control the pointer, the keys and the music from the sofa.

**How it works.** The phone sends short lines such as “move by 5, 2”. A list of allowed keys decides what gets through.

Code: [link/session.blood](../link/session.blood), [link/input.blood](../link/input.blood) · [Picture](../site/public/shots/touchpad.webp)

<a id="second"></a>

### Virtual Display

Show a screen of the PC on the phone or tablet.

**How it works.** Up to ten pictures a second go to the phone as JPEG.

Code: [link/session.blood](../link/session.blood), [link/native/screen.cpp](../link/native/screen.cpp) · [Picture](../site/public/shots/second.webp)

<a id="disk"></a>

### Disk map

Choose a drive or a folder and see what takes up space, as a map and as a list.

**How it works.** Eight threads list the folders, each with one buffer that it uses again and again. All names lie in one long text and all entries in one row, which is why millions fit into memory. On the map each rectangle is as large as its share.

Code: [files/scan.blood](../files/scan.blood), [files/tree.blood](../files/tree.blood), [files/tiles.blood](../files/tiles.blood) · [Picture](../site/public/shots/disk.webp)

<a id="uninstall"></a>

### Uninstaller

Remove a program with its own uninstaller, and then the folders it left.

**How it works.** The list is the one of Windows. BloodTray only starts uninstallers that it can recognise for sure. For all others it opens the settings of Windows.

Code: [files/programs.blood](../files/programs.blood), [files/guard.blood](../files/guard.blood) · [Picture](../site/public/shots/uninstall.webp)

<a id="duplicate"></a>

### Duplicate

Find files that are there twice, and if you like pictures and videos that look alike. Nothing is deleted.

**How it works.** Only files of the same size can be copies. Of those the first 64 KB are compared by a checksum (SHA-256), and only if that is equal the whole. Six files are read at once.

Code: [files/twins.blood](../files/twins.blood) · [Picture](../site/public/shots/duplicate.webp)

<a id="restore"></a>

### Restore

Get back deleted files with Microsoft's Windows File Recovery.

**How it works.** BloodTray writes the command for that program and starts it. It asks you itself before it does anything.

Code: [files/recover.blood](../files/recover.blood) · [Picture](../site/public/shots/restore.webp)

<a id="limiter"></a>

### Limiter

Choose the whole PC or one program and hold its downloads to a speed.

**How it works.** A second copy of BloodTray with administrator rights loads the driver WinDivert, which hands it the packets that arrive. It holds back those that come too early. It ends with BloodTray.

Code: [online/limiter.blood](../online/limiter.blood), [online/native/limiter.cpp](../online/native/limiter.cpp) · [Picture](../site/public/shots/limiter.webp)

<a id="netcheck"></a>

### Internet speed

Press start and read ping, download and upload.

**How it works.** First seven short questions measure the delay. Then several transfers run at once for about seven seconds each way, and what comes in is counted ten times a second. At most 150 MB come and 50 MB go.

Code: [online/netcheck.blood](../online/netcheck.blood), [online/native/lines.cpp](../online/native/lines.cpp) · [Picture](../site/public/shots/netcheck.webp)

<a id="paper"></a>

### Documents & PDF

Turn Word, Excel and pictures into a PDF, pages into pictures, scans into text, or make a PDF smaller.

**How it works.** Windows draws and reads PDF pages. LibreOffice and Ghostscript do the rest if you have them.

Code: [engine/paper.blood](../engine/paper.blood), [vision/native/pdf.cpp](../vision/native/pdf.cpp) · [Picture](../site/public/shots/paper.webp)

<a id="symbols"></a>

### Symbol library

Search arrows, currencies, letters and more. A click copies the symbol.

**How it works.** The groups are part of the program. The search compares your word with the names in English and Czech.

Code: [core/symbols.blood](../core/symbols.blood) · [Picture](../site/public/shots/symbols.webp)

<a id="antiscreenshare"></a>

### Anti screen share

Cover all monitors, so that captures and shared screens show black. You see everything as before.

**How it works.** A see-through window lies over the screens, and Windows is told that it may only show on real monitors. In a capture it is black, and it covers everything.

Code: [desk/native/desk.cpp](../desk/native/desk.cpp), [app/desk_cover.blood](../app/desk_cover.blood) · [Picture](../site/public/shots/antiscreenshare.webp)

## Text

<a id="count"></a>

### Word count

Type or paste a text. Characters, words and lines are counted as you type.

**How it works.** The text is read 32 bytes at a time. For each block the processor answers with bit masks: which bytes are spaces, which are line breaks, which start a character. Words are the places where a space is followed by something else, so counting them is counting bits. Only blocks with rare Unicode spaces are read letter by letter.

Code: [core/text.blood](../core/text.blood) · [Picture](../site/public/shots/count.webp)

<a id="case"></a>

### Letter case

Paste a text and choose ABC, abc or Abc.

**How it works.** Blocks of 32 plain letters are turned at once by flipping one bit of each letter. Other letters come from a table made from the Unicode data, with full forms such as ß to SS and the Greek final sigma.

Code: [core/case.blood](../core/case.blood), [core/case_table.blood](../core/case_table.blood) · [Picture](../site/public/shots/case.webp)

<a id="lines"></a>

### Clean lines

Paste lines and choose to clean them, sort them or keep each only once. Empty lines and spaces at the ends always go.

**How it works.** The lines are never copied. Only their places in the text are kept, sorted and compared. Two numbers made from the first 16 letters settle most comparisons, and a table of places finds repeats.

Code: [core/text.blood](../core/text.blood) · [Picture](../site/public/shots/lines.webp)

<a id="json"></a>

### JSON formatter

Paste JSON to make it readable, or to take out all spaces.

**How it works.** The text is checked and then written anew piece by piece, without building a tree of it. So numbers and strings stay exactly as they were typed.

Code: [core/json_format.blood](../core/json_format.blood) · [Picture](../site/public/shots/json.webp)

<a id="b64"></a>

### Base64

Turn a text into Base64, or back.

**How it works.** Blood's own library packs three bytes into four letters. Decoding refuses anything that isn't proper Base64 or proper text afterwards.

Code: [core/text.blood](../core/text.blood) · [Picture](../site/public/shots/b64.webp)

<a id="urlencode"></a>

### URL encoding

Make a text safe for a web address, or read one that is escaped.

**How it works.** Every byte that may not stand in an address becomes a % and two digits. Decoding leaves a lone % as it is, as QUANT does.

Code: [core/text.blood](../core/text.blood) · [Picture](../site/public/shots/urlencode.webp)

<a id="clipboard"></a>

### Universal Clipboard

Copy on one device and paste on the other.

**How it works.** What a password manager marks as private, and what was copied before the phone came, stays on the PC.

Code: [link/session.blood](../link/session.blood), [link/talk.blood](../link/talk.blood) · [Picture](../site/public/shots/clipboard.webp)

<a id="ocr"></a>

### Live OCR

Choose an area of the screen and copy its text, once or again and again.

**How it works.** Windows has a reader for text in pictures. BloodTray hands it the area, and when it goes on reading it looks about twice a second.

Code: [desk/reader.blood](../desk/reader.blood), [desk/native/ocr.cpp](../desk/native/ocr.cpp) · [Picture](../site/public/shots/ocr.webp)

<a id="translate"></a>

### Live Translator

Translate a part of the screen, your reply or a picture.

**How it works.** The text is read as in Live OCR on your PC. Only the text goes to Google's translation service, and only after you have agreed.

Code: [desk/translate.blood](../desk/translate.blood), [desk/reader.blood](../desk/reader.blood) · [Picture](../site/public/shots/translate.webp)

## Time

<a id="watch"></a>

### Stopwatch

Start, pause and note laps. It goes on while the window is hidden.

**How it works.** It counts nothing. It remembers when it was started and subtracts, so it can't drift, however slowly the window is drawn.

Code: [core/clock.blood](../core/clock.blood) · [Picture](../site/public/shots/watch.webp)

<a id="countdown"></a>

### Countdown

Set the minutes. At the end a notification of Windows tells you, without a sound.

**How it works.** The same clock as the stopwatch, read the other way round.

Code: [core/clock.blood](../core/clock.blood), [app/update_clock.blood](../app/update_clock.blood) · [Picture](../site/public/shots/countdown.webp)

<a id="draw"></a>

### Random picker

Paste a list and let chance pick from it.

**How it works.** The lines are shuffled only as far as they are needed (Fisher and Yates), with Windows' random numbers, so every line is as likely as any other.

Code: [core/live.blood](../core/live.blood) · [Picture](../site/public/shots/draw.webp)
