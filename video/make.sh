#!/usr/bin/env bash
# Makes the launch film in out/video: the full one, and a small one for places that take 10 MB at most.
set -e
cd "$(dirname "$0")"
out=../out/video; mkdir -p "$out"; name=bloodtray-1.0
node pictures.mjs
python music.py "$out/$name.wav" &
node render.mjs "$out/$name" 60 8
wait
# The limiter leaves room for what the AAC adds to the peaks.
sound="loudnorm=I=-14:TP=-2:LRA=7,aresample=48000,alimiter=limit=0.68:level=false:attack=2:release=60"
ffmpeg -y -loglevel error -framerate 60 -i "$out/$name/%05d.jpg" -i "$out/$name.wav" -t 60 -af "$sound" \
  -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p" -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -preset medium -crf 16 -c:a aac -b:a 256k -movflags +faststart "$out/$name-1080p60.mp4"
ffmpeg -y -loglevel error -i "$out/$name-1080p60.mp4" -r 30 -vf "scale=1280:-2" -c:v libx264 -preset slow -crf 25 -maxrate 1050k -bufsize 2100k \
  -c:a aac -b:a 128k -movflags +faststart "$out/$name-small.mp4"
ls -la "$out"/*.mp4
