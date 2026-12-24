#!/usr/bin/env bash
# Legal synthetic VIDEO with an existing recorded, nonmusical shutter. No tone or soundtrack synthesis.
set -euo pipefail; cd "$(dirname "$0")/.."; mkdir -p public
seconds="${1:-38}"
case "$seconds" in ''|*[!0-9]*) exit 2;; esac
for spec in 'ac3 mp4' 'eac3 mkv'; do
  read -r codec ext <<< "$spec"
  ffmpeg -y -hide_banner -loglevel error -f lavfi -i "testsrc2=size=320x180:rate=25" -stream_loop -1 -i fixture/camera-shutter.oga -map 0:v:0 -map 1:a:0 -t "$seconds" -c:v libx264 -preset veryfast -pix_fmt yuv420p -g 50 -keyint_min 50 -sc_threshold 0 -bf 2 -c:a "$codec" -b:a 192k -ar 48000 -ac 2 -metadata title="Split audio test; shutter: horsthorstensen, CC BY-SA 3.0" "public/test-$codec.$ext"
done
