#!/usr/bin/env bash
# Disposable HTTPS loopback fixture server, never connect the test to production.
set -euo pipefail
cd "$(dirname "$0")/.."; : "${TORRSERVER:?}" "${LAMPA_SOURCE:?}" "${CHROMIUM:?}"
tmp="$(mktemp -d)";pids=();onexit(){ for p in "${pids[@]}"; do kill "$p" 2>/dev/null||:; done; rm -rf "$tmp"; };trap onexit EXIT
mkdir -p public/lampa;cp "$LAMPA_SOURCE"/public/index.html "$LAMPA_SOURCE"/dest/app.js public/lampa/;cp -R "$LAMPA_SOURCE"/public/{vender,img,css,fonts,lang} public/lampa/
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=localhost' -keyout "$tmp/key.pem" -out "$tmp/cert.pem" >"$tmp/tls.log" 2>&1
"$TORRSERVER" --ip 127.0.0.1 --port 18790 --torrentaddr 127.0.0.1:48379 --pubipv4 127.0.0.1 --path "$tmp" --logpath "$tmp/log" >"$tmp/ts.log" 2>&1 & pids+=("$!")
python scripts/isolated-torrent.py "$tmp"
node profile-plugin/test-local-ui.mjs "$tmp/hash.txt" "$tmp/key.pem" "$tmp/cert.pem"
