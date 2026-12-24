#!/usr/bin/env bash
# Legal synthetic VIDEO with an existing recorded, nonmusical shutter. No tone or soundtrack synthesis.
set -euo pipefail; cd "$(dirname "$0")/.."; mkdir -p public
seconds="${1:-38}"
case "$seconds" in ''|*[!0-9]*) exit 2;; esac
for spec in 'ac3 mp4' 'eac3 mkv'; do
  read -r codec ext <<< "$spec"
  ffmpeg -y -hide_banner -loglevel error -f lavfi -i "testsrc2=size=320x180:rate=25" -stream_loop -1 -i fixture/camera-shutter.oga -map 0:v:0 -map 1:a:0 -t "$seconds" -c:v libx264 -preset veryfast -pix_fmt yuv420p -g 50 -keyint_min 50 -sc_threshold 0 -bf 2 -c:a "$codec" -b:a 192k -ar 48000 -ac 2 -metadata title="Split audio test; shutter: horsthorstensen, CC BY-SA 3.0" "public/test-$codec.$ext"
done

# Original HEVC with B-frames tests exact ISO decode timing independently of this browser's HEVC access.
ffmpeg -y -hide_banner -loglevel error -f lavfi -i "testsrc2=size=320x180:rate=25" -stream_loop -1 -i fixture/camera-shutter.oga -map 0:v:0 -map 1:a:0 -t "$seconds" -c:v libx265 -preset ultrafast -x265-params 'pools=none:frame-threads=2:log-level=error:keyint=50:min-keyint=50:scenecut=0' -tag:v hvc1 -c:a eac3 -ac 2 -ar 48000 -b:a 192k public/test-hevc-eac3.mp4

# Native harness controls only. Both copy existing packet bytes; no audio or video re-encoding.
ffmpeg -y -hide_banner -loglevel error -i public/test-ac3.mp4 -t 7 -map 0:v:0 -c copy public/test-h264-videoonly.mp4
ffmpeg -y -hide_banner -loglevel error -i public/test-eac3.mkv -map 0:v:0 -map 0:a:0 -c copy public/test-native-eac3.mp4
