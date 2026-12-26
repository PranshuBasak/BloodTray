#!/usr/bin/env bash
# Makes the launch film in out/video: the full one, and a small one for places that take 10 MB at most.
set -e
cd "$(dirname "$0")"
out=../out/video; mkdir -p "$out"
python music.py "$out/music.wav" &
node render.mjs "$out/frames" 60 6
wait
sound="loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000"
ffmpeg -y -loglevel error -framerate 60 -i "$out/frames/%05d.jpg" -i "$out/music.wav" -t 48 -af "$sound" \
  -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p" -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -preset medium -crf 16 -c:a aac -b:a 256k -movflags +faststart "$out/traylit-launch-1080p60.mp4"
ffmpeg -y -loglevel error -i "$out/traylit-launch-1080p60.mp4" -r 30 -vf "scale=1280:-2" -c:v libx264 -preset slow -crf 25 -maxrate 1300k -bufsize 2600k \
  -c:a aac -b:a 128k -movflags +faststart "$out/traylit-launch-small.mp4"
ls -la "$out"/*.mp4
