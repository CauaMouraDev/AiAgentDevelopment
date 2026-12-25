#!/bin/bash
# encode.sh <pasta_quadros> <nome> : gera webm (VP9), mp4 (H.264) e pôster jpg em public/media
set -e
src="$1"; name="$2"; dst="$(cd "$(dirname "$0")/../.." && pwd)/public/media"
mkdir -p "$dst"
ffmpeg -nostdin -y -loglevel error -framerate 24 -i "$src/f%04d.png" -c:v libvpx-vp9 -crf "${VP9_CRF:-42}" -b:v 0 -g 240 -row-mt 1 -deadline good -cpu-used 2 -pix_fmt yuv420p -an "$dst/$name.webm"
ffmpeg -nostdin -y -loglevel error -framerate 24 -i "$src/f%04d.png" -c:v libx264 -crf "${X264_CRF:-27}" -preset slow -pix_fmt yuv420p -movflags +faststart -an "$dst/$name.mp4"
ffmpeg -nostdin -y -loglevel error -i "$src/f0001.png" -q:v 4 "$dst/$name.jpg"
ls -la "$dst/$name".*
