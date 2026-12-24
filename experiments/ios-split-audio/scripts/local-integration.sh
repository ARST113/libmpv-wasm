#!/usr/bin/env bash
# Explicitly pass unmodified upstream TorrServer binary, user's local built frontend, and Chromium.
# All addresses hardcoded loopback; never use this to configure a real server.
set -euo pipefail
cd "$(dirname "$0")/.."; : "${TORRSERVER:?Set to verified official MatriX binary}" "${LAMPA_SOURCE:?Set to local Lampa source built with dest/app.js}" "${CHROMIUM:?Set to browser}"
tmp="$(mktemp -d)";pids=();onexit(){ for p in "${pids[@]}"; do kill "$p" 2>/dev/null||:; done; };trap onexit EXIT
mkdir -p public/lampa;cp "$LAMPA_SOURCE"/public/index.html "$LAMPA_SOURCE"/dest/app.js public/lampa/;cp -R "$LAMPA_SOURCE"/public/{vender,img,css,fonts,lang} public/lampa/
node scripts/serve.mjs >"$tmp/web.log" 2>&1 & pids+=("$!")
"$TORRSERVER" --ip 127.0.0.1 --port 18790 --torrentaddr 127.0.0.1:48379 --pubipv4 127.0.0.1 --path "$tmp" --logpath "$tmp/log" >"$tmp/ts.log" 2>&1 & pids+=("$!")
python scripts/isolated-torrent.py "$tmp"
node scripts/own-frontend.mjs "$tmp/hash.txt"

