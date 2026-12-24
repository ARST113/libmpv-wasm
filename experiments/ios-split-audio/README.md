# iOS browser split-audio spike (not a release)
This is a new, optional page in the old libmpv-wasm repository. **No mpv is loaded.** The server only serves byte ranges. Safari/Chromium decodes the original H.264/HEVC video elementary stream using a video-only fragmented MP4; AC-3/E-AC-3 packets alone go through FFmpeg WASM in a Worker and timestamped PCM is rendered by an AudioWorklet. No AAC encode, no server transcode, no native app. The JavaScript build contains the optimized @mediabunny/ac3 package (also ships unused encoder code; only the decoder is registered). Software/hardware video decoding is the browser's choice.

## Run locally
Requires Node 22+, npm, FFmpeg with x264/ac3/eac3, ffprobe. On a clean checkout:
```sh
cd experiments/ios-split-audio
npm ci --ignore-scripts
node scripts/build.mjs
bash scripts/fixtures.sh
node scripts/packet-proof.mjs public/test-eac3.mkv
node scripts/strict-iso-proof.mjs public/test-ac3.mp4 public/test-hevc-eac3.mp4
node scripts/ground-truth.mjs public/test-ac3.mp4 public/test-eac3.mkv
node scripts/serve.mjs
```
Open http://127.0.0.1:8765 and press **Начать**. For the other sample use `/?fixture=mkv`. Choose **Сначала обычный плеер** for native container/codec detection; the default forces the fallback even when the browser could accept native AC-3. A positive `canPlayType` is a hint, not proof it selected the intended track. The split path detects MSE support for the exact video codec. On iPhone the fallback requires ManagedMediaSource (iOS 17.1+) and opt-out of remote playback; selecting it disables AirPlay for the experiment.

**Using an existing legal film:** paste its direct HTTP(S) file URL, not a magnet, catalog page or torrent-management endpoint. Do not paste credentials into a URL, into issues or CI. The test only reads the specified stream. Cross-origin sources must support CORS and expose Content-Range; the player rejects 200 responses to avoid downloading a whole film. On phones use HTTPS with a trusted certificate. Loopback on a phone is the phone, not your laptop; an iOS Simulator can reach a service on its Mac via loopback.

**Optional Lampa integration:** serve the built public folder under the *same origin* as a private/test Lampa instance (or use an isolated same-origin local reverse proxy for testing). Add just its `lampa-spike.js` to that test profile. Launch a film in Lampa/TorrCatalog normally, then press **Тест WASM-звука** followed by **Начать**. This overlay passes the authorized stream directly to the page; no external relay, logging of film URLs, global JS edit, subscription edit or production deployment. It deliberately refuses to send private playback links to a third-party origin. For local/open-file Lampa pages with different origins use the standalone trusted test page instead. We do not request credentials or bypass a server's authentication.

## Timing / bounds
- One Mediabunny input opens MP4 or Matroska via Range reads with an 8 MiB source cache. The test selects the primary video and the first AC-3/E-AC-3 audio track. No HDR, Atmos object rendering, subtitles, DRM or AirPlay claims. Stereo, mono and conventional 5.1 are supported (explicit stereo fold-down, LFE omitted).
- For progressive MP4, a bounded Range read of the original moov extracts STTS/CTTS, timescale and avcC/hvcC sample entry. Those ORIGINAL decode timings, presentation offsets and video packet bytes go directly into new video-only fMP4 fragments. Each epoch maps the preceding keyframe's decode base to audio PTS. Discontinuous edits, encrypted entries, huge headers and unexpected sample numbering fail closed. For MKV/fragmented MP4, the general demuxer preserves packet PTS/decode order and reconstructs DTS because Matroska may not specify a separate decode timestamp. Independent ffprobe compares every packet SHA-256 and relative PTS/DTS (B-frames) on the H.264 MP4/MKV and HEVC MP4 fixtures. No assertion about arbitrary VFR, fragmented HEVC or open GOPs.
- User seeks start a new generation at the preceding keyframe; stale media and queued audio are discarded. Pause, waiting and seek flush audio. The media timeline is master. Video frame callbacks and AudioContext.getOutputTimestamp (fallback uses estimated output latency) relate visual PTS to the audio clock; worklet resamples to actual output rate and makes bounded rate corrections (±0.5%, hard correction >80 ms).
- PCM lookahead 850 ms, video lookahead ~8 seconds plus a GOP, buffer trimming and epoch invalidation. Underflow means silence, never recycled sound. Live stats include nonzero PCM peak, decoded/rendered audio, silence/underflow count, queue, correction count and estimated timing error. These are software timestamps, **not an optical/acoustic measurement of physical lip-sync**.
- Safari smoke uses Apple's safaridriver on a booted iPhone simulator (standard macOS public Actions runner). It never substitutes desktop WebKit. It checks MSE/AC-3 and E-AC-3, pause/resume and forward/back seeks, then a 30-minute real-time soak using a repeated legal fixture. CPU/RSS samples are host simulator process observations only. Silicon decode, Dolby output, HDR, heat/battery and actual television/phone playback still require a physical device.

## Sources and licenses
[Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0) and its [AC-3 extension](https://mediabunny.dev/guide/extensions/ac3) (MPL-2.0 glue + FFmpeg LGPL-2.1-or-later; exact revision, relinking and source are in the pinned package README/licenses). The package is installed during development and built locally; no CDN fetch when the player opens. See `fixture/NOTICE.md` for the camera shutter recording, CC BY-SA 3.0. No external films are stored or checked into this repository.
[WebKit iOS 17.1](https://webkit.org/blog/14735/) · [ISO BMFF MSE format](https://www.w3.org/TR/mse-byte-stream-format-isobmff/) · [AudioWorklet](https://www.w3.org/TR/webaudio/).


**Local regression evidence.** Both H.264 containers played through the split browser path, paused/resumed, and sought forwards and back. A loopback-only test interrupted video feeding until the real media element emitted `waiting`: playback time and PCM emission stopped; both recovered on new fragments. The per-sample oracle compares the recorded audio decoded by WASM with native FFmpeg; the MP4 priming edit offset is reported, not assumed zero. `scripts/local-stress.mjs` also probes HEVC; a browser without a matching MSE decoder reports unsupported instead of silently decode/transcoding video in software. All results are auxiliary to a real Lampa + authorized production-file test; no public provider is in this repo or CI.
