#!/usr/bin/env bash
# Download yt-dlp + ffmpeg sidecars and place them under
# src-tauri/binaries/{yt-dlp,ffmpeg}-{target-triple} so Tauri's externalBin
# config picks them up at build time.
#
# Detects host platform from `uname`; downloads only the matching pair plus
# (on macOS) both x86_64 and aarch64 if possible — the macOS yt-dlp binary
# is a universal2 fat binary, so we just symlink it for both triples.

set -euo pipefail

cd "$(dirname "$0")/.."

BINARIES_DIR="src-tauri/binaries"
mkdir -p "$BINARIES_DIR"

UNAME_S="$(uname -s)"
UNAME_M="$(uname -m)"

YTDLP_BASE="https://github.com/yt-dlp/yt-dlp/releases/latest/download"

# We need a writable temp dir for archives.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fetch() {
  local url="$1" out="$2"
  echo "  → $url"
  curl -fL --retry 3 --retry-delay 2 -o "$out" "$url"
}

case "$UNAME_S" in
  Darwin)
    echo "▸ Platform: macOS"
    YTDLP_BIN="yt-dlp_macos"
    fetch "$YTDLP_BASE/$YTDLP_BIN" "$TMP/yt-dlp"
    chmod +x "$TMP/yt-dlp"
    cp "$TMP/yt-dlp" "$BINARIES_DIR/yt-dlp-aarch64-apple-darwin"
    cp "$TMP/yt-dlp" "$BINARIES_DIR/yt-dlp-x86_64-apple-darwin"
    chmod +x "$BINARIES_DIR/yt-dlp-aarch64-apple-darwin" "$BINARIES_DIR/yt-dlp-x86_64-apple-darwin"

    echo "▸ Fetching ffmpeg for macOS"
    fetch "https://evermeet.cx/ffmpeg/getrelease/zip" "$TMP/ffmpeg.zip"
    (cd "$TMP" && unzip -q -o ffmpeg.zip)
    if [ ! -f "$TMP/ffmpeg" ]; then
      echo "ffmpeg binary not found after unzip" >&2
      exit 1
    fi
    cp "$TMP/ffmpeg" "$BINARIES_DIR/ffmpeg-aarch64-apple-darwin"
    cp "$TMP/ffmpeg" "$BINARIES_DIR/ffmpeg-x86_64-apple-darwin"
    chmod +x "$BINARIES_DIR/ffmpeg-aarch64-apple-darwin" "$BINARIES_DIR/ffmpeg-x86_64-apple-darwin"
    ;;

  Linux)
    echo "▸ Platform: Linux ($UNAME_M)"
    if [ "$UNAME_M" = "aarch64" ] || [ "$UNAME_M" = "arm64" ]; then
      YTDLP_BIN="yt-dlp_linux_aarch64"
      TARGET="aarch64-unknown-linux-gnu"
    else
      YTDLP_BIN="yt-dlp_linux"
      TARGET="x86_64-unknown-linux-gnu"
    fi
    fetch "$YTDLP_BASE/$YTDLP_BIN" "$BINARIES_DIR/yt-dlp-$TARGET"
    chmod +x "$BINARIES_DIR/yt-dlp-$TARGET"

    echo "▸ Fetching ffmpeg for Linux"
    if [ "$UNAME_M" = "aarch64" ] || [ "$UNAME_M" = "arm64" ]; then
      FF_URL="https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-linuxarm64-gpl.tar.xz"
    else
      FF_URL="https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-linux64-gpl.tar.xz"
    fi
    fetch "$FF_URL" "$TMP/ffmpeg.tar.xz"
    (cd "$TMP" && tar -xf ffmpeg.tar.xz)
    FF_PATH="$(find "$TMP" -type f -name ffmpeg -perm -u+x | head -n1)"
    if [ -z "$FF_PATH" ]; then
      echo "ffmpeg binary not found in archive" >&2
      exit 1
    fi
    cp "$FF_PATH" "$BINARIES_DIR/ffmpeg-$TARGET"
    chmod +x "$BINARIES_DIR/ffmpeg-$TARGET"
    ;;

  *)
    echo "Unsupported platform $UNAME_S — use scripts/fetch-binaries.ps1 on Windows." >&2
    exit 1
    ;;
esac

echo "✓ Sidecars ready under $BINARIES_DIR/"
ls -lh "$BINARIES_DIR" | grep -vE '^\.|gitignore|^total'
