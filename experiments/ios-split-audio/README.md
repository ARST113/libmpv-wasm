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

**Optional Lampa integration:** serve the built public folder under the *same origin* as a private/test Lampa instance (or use an isolated same-origin local reverse proxy for testing). Add just its `lampa-spike.js` to that test profile. In the isolated profile press **Тест WASM-звука** once, then launch the chosen film in Lampa/TorrCatalog and press **Начать**. If the original player is already running you may instead press **Открыть в тестовом плеере**. This overlay passes the authorized stream directly to the page; no external relay, logging of film URLs, global JS edit, subscription edit or production deployment. It deliberately refuses to send private playback links to a third-party origin. For local/open-file Lampa pages with different origins use the standalone trusted test page instead. We do not request credentials or bypass a server's authentication.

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

## Reproduce the original frontend + TorrServer interoperability check

This is **not the owner’s production library or an iPhone**. Built the owner’s own [Lampa sources](https://github.com/ARST113/lampa-source/tree/6e34dabf768e21a135fd7733228dbd1d004e31e0) and used the [unmodified Go binary MatriX.152](https://github.com/YouROK/TorrServer/releases/tag/MatriX.152) in an isolated Linux test. The browser may contact only loopback; all URLs, listeners and settings in the fixture test are local. Prefer a disposable network namespace: the upstream binary looks for its public IP/trackers at process startup even when no public torrent is loaded. A fixed legal clip is split into checksum-matching pieces in a disposable **warm disk cache** and the private .torrent is loaded into the real server. This tests the real HTTP API, not public swarm throughput. The MP4 has a trailing free box just to align the final cache piece.

1. In a disposable checkout of that exact Lampa revision: install its existing dependencies (`npm install --ignore-scripts --legacy-peer-deps`), append `exports.isolatedTestBuild=series(merge);` to the temporary copy of its gulpfile, then `./node_modules/.bin/gulp isolatedTestBuild`. This produces `dest/app.js`; no source commit or changes to the production app are required.
2. Build the POC and short fixtures as above. Supply a local Chromium executable and the official TorrServer Linux x86_64 binary; the one tested here hashes to `0bb8209079ce8a4babe0ff07f3b92cea01bfe93c8741ecdc1b62d6e250e457bb` (SHA-256).
3. `TORRSERVER=/path/TorrServer-linux-amd64 LAMPA_SOURCE=/path/to/lampa-source CHROMIUM=/path/to/chromium bash scripts/local-integration.sh` (Python 3, curl, Node). A new disposable directory is used for TorrServer; never pass a production data path. See [verified machine output](evidence/own-frontend-local-torrserver.json).

The browser test calls Lampa’s real Player.play, checks the real create event and exact preload→play link conversion, opens the same-origin isolated player, reads from the real /stream endpoint, then seeks. Stock MatriX does not expose Content-Range to a cross-origin browser; a validated 200 HEAD with full content length plus the exact 206 length enables the normal Range reads, without adding credentials or changing CORS. A full HTTP 200 on a Range request, unavailable HEAD length, unexpected byte length or network/auth failure is not accepted. The owner’s live library and a real feature with its own AC-3/E-AC-3 soundtrack still need independent verification.

## Auxiliary WebKit and long-range checks

- On Linux, the real Playwright WebKit/WPE build 2026-12-16 v27.2 (Debian 13, GStreamer) reports MSE, ManagedMediaSource and H.264 support. `WEBKIT=/path/to/minibrowser-wpe/MiniBrowser node scripts/auxiliary-webkit.mjs` verifies MP4/AC-3 and MKV/E-AC-3 plus forward seek; start the same local `serve.mjs` beforehand. A UA identifying itself as desktop Safari does NOT turn this engine into Mobile Safari. [Results](evidence/linux-webkit.json).
- The original Lampa + stock local warm-cache TorrServer integration script also works with `PLAYWRIGHT_ENGINE=webkit WEBKIT=/path/to/minibrowser-wpe/MiniBrowser REPORT=report-own-frontend-wpe-torrserver.json`; pass the same other environment variables. [Results](evidence/own-frontend-wpe-torrserver.json).
- For a long seek/soak control, create a time-extended technical copy of the bundled clip (`ffmpeg -y -stream_loop 48 -i public/test-ac3.mp4 -t 1820 -c copy public/long-ac3.mp4`); this loops existing material, not a feature film. Start `serve.mjs` and run `node scripts/large-seek.mjs` and `node scripts/soak-linux.mjs` (default target 1800 seconds, actually elapsed in real time). [Long-seek results](evidence/linux-long-seeks.json).

- Thirty-minute Linux Chromium control: [machine report](evidence/linux-soak-30m.json) for baseline commit e51db16b0f. 30 min actually elapsed, video continued throughout, 77,500 software time comparisons yielded p95 11.89 ms, 0 hard-resyncs; browser reported two dropped video frames and ~2.78 s PCM underflow accrued. These measurements include startup/loop discontinuities and are not an acoustic test.
- WPE initially advertised HEVC but playback waited indefinitely while the pump awaited `video.play()` with only one buffered fragment. Fixed by continuing bounded fragment delivery concurrently with the playback promise. The post-fix auxiliary WPE regression includes native AC-3, E-AC-3 fallback for H.264 and HEVC + E-AC-3, seek/pause/resume and backward seek. [Results](evidence/linux-webkit-control.json). The baseline soak was completed on H.264 before this decoder-start change; post-fix runs were short regressions. No Mobile Safari/real phone claim.
- The post-startup-fix Chromium H.264 AC3/EAC3 pause/forward/back-seek checks and deliberate buffering interruption passed again; PCM stopped during the true waiting event, then resumed. HEVC in this Chromium build explicitly reports no MSE support. [Post-fix results](evidence/linux-chromium-post-fix.json).

## Check the codecs on a physical iPhone (separate phone lab)

`phone-lab.html` is a private/offline-capable lab, not a production Lampa plugin. It lists only the four bundled test files and never asks for credentials. The existing recorded camera shutter fixture is the only audio. Test H.264/AC-3, H.264/E-AC-3 in MKV and MP4, HEVC/E-AC-3, native-first vs forced split, pause, and seek; copy the diagnostics without media URLs. The built-in files are each under 4 MiB and read once into a bounded BlobSource, with exact ISO MP4 timing read from that same file. This is a separate `local-file-buffer` transport for static preview hosts that cannot serve Range; it does not pretend to measure network Range (counter remains zero). The ordinary page/plugin still requires actual correct HTTP 206. The page needs a trusted secure context on the phone.

```sh
npm ci --ignore-scripts
bash scripts/fixtures.sh
npm run build
bash scripts/package-phone-lab.sh /absolute/path/to/phone-lab
```

Serve that directory unchanged with trusted HTTPS, or use `node scripts/serve.mjs` and `/phone-lab.html` on localhost. No new services, production hosting changes, or private credentials are required to build the lab. Actual iPhone confirmation remains separate from Linux tests.

## Optional, per-profile Safari torrent test (manual installer)

The separate experimental bridge in `profile-plugin/` adds **only** an explicit test item to Lampa's real `torrent_file:onlong` menu. Normal file selection, Player.play, Online, player configuration, preload and history are untouched. It waits for a second explicit Start gesture before reading a stream, and does not add a credential or override CORS. Unknown/unverified account profiles, desktop and non-Safari UAs fail closed; an account-profile change also closes the overlay. The guard deliberately uses the server-account profile field rather than the independent CUB profile.

Build with a profile digest obtained through the authorized administrative configuration, not a username, password or user-visible identifier. The digest is **only a client-side UI guard, not an authentication mechanism**. Do not commit the deployment-specific value or generated bridge.

```sh
npm ci --ignore-scripts
PROFILE_GUARD_SHA256=<64-lowercase-hex-digest> node profile-plugin/build.mjs
node profile-plugin/test-bridge.mjs
```

All files with prefix `ios-torrent-lab-v1-` must be served from the same trusted HTTPS origin as Lampa. The decoder worker's generated static string is partitioned into bounded ordered data-only scripts, verified losslessly at build time; no dynamic eval. In the intended profile, add the versioned bridge URL via Settings → Extensions → Add Plugin. Reload. Long-press an actual legal TorrServer file and select the iOS AC-3/E-AC-3 test; select Start. Use Copy Report to manually share the sanitized technical report (frame, buffer, PCM and timing metrics; no media URL/title/hash or credentials). The isolated player can be closed at any time. To remove the extension, tap its entry in Extensions, select Remove and reload. Do not enable this bridge globally or treat profile assignment as proven simply because its file is uploaded.

The Linux integration control uses a disposable real Go TorrServer (private local cache, no swarm) behind HTTPS loopback and an original Lampa build. It deliberately overrides the UA only to exercise the iOS UI guard; this is **not** iOS playback evidence. For a synthetic local profile, build with its SHA-256, then run `profile-plugin/local-ui.sh` with the same TORRSERVER, LAMPA_SOURCE and CHROMIUM parameters as the existing local integration. No production service or private profile is required for those tests.
