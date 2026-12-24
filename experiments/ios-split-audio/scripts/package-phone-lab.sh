#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:?Supply output directory}"
out="$(python3 -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).resolve())' "$out")"
mkdir -p "$out/notices"
cp public/phone-lab.html "$out/index.html"
cp public/{phone-lab.js,player.bundle.js,pcm-worklet.js,test-ac3.mp4,test-eac3.mkv,test-native-eac3.mp4,test-hevc-eac3.mp4} "$out/"
cp fixture/NOTICE.md "$out/notices/NOTICE.md"
cp node_modules/mediabunny/LICENSE "$out/notices/Mediabunny-MPL-2.0.txt"
cp node_modules/@mediabunny/ac3/LICENSE "$out/notices/AC3-MPL-2.0.txt"
cp node_modules/@mediabunny/ac3/licenses/ffmpeg/{COPYING.LGPLv2.1,LICENSE.md} "$out/notices/"
cat >>"$out/notices/NOTICE.md" <<'NOTICE'

Player source and build instructions: https://github.com/ARST113/libmpv-wasm/pull/1. Dependency versions: Mediabunny and its AC3 extension 1.66.8. Corresponding package and build/relinking information: https://www.npmjs.com/package/@mediabunny/ac3/v/1.66.8. See the supplied FFmpeg license files for its LGPL source details. No user media or credentials are hosted.
NOTICE
cat >"$out/README.txt" <<'DOC'
iPhone/Safari test lab. Serve this directory unchanged via trusted HTTPS (or localhost during development), then open index.html in Safari. file:// is not a trusted-origin replacement on iOS. Choose H.264 / AC-3, press Start, pause/resume, seek ~20s and back, copy the diagnostics. Repeat MKV, MP4 E-AC-3 and HEVC. The test video is synthetic and uses a previously recorded camera shutter sound licensed CC BY-SA. The lab loads each tiny bundled known fixture once (maximum 4 MiB), so works on static hosting without HTTP Range; that path is marked local-file-buffer, not a streaming/network benchmark. It never accepts arbitrary remote URLs or credentials. The ordinary separate experiment page still uses real HTTP Range.
DOC
