#!/usr/bin/env bash
# Build every OS-icon size (Tauri bundle requirements + Windows Store tiles)
# from a single 1024×1024 source PNG. Idempotent — safe to re-run.
#
# Source: assets/logo/app-icon.png  (squircle, dark BG)
# Output: src-tauri/icons/* (replaces 16 default Tauri icons)
#
# Tooling (macOS host):
#   sips      — built-in image resizer
#   iconutil  — built-in .icns packager
#   magick    — ImageMagick, for .ico (brew install imagemagick)
#
# On non-macOS hosts the .icns step is skipped with a warning. The repo's
# committed icon.icns stays usable for Linux/Windows builds.

set -euo pipefail

cd "$(dirname "$0")/.."

SRC="assets/logo/app-icon.png"
OUT="src-tauri/icons"

if [ ! -f "$SRC" ]; then
  echo "✗ source not found: $SRC" >&2
  echo "  Drop the 1024×1024 squircle PNG there first." >&2
  exit 1
fi

# Sanity-check resolution
if command -v sips >/dev/null 2>&1; then
  W=$(sips -g pixelWidth "$SRC" | awk '/pixelWidth/{print $2}')
  if [ "$W" -lt 1024 ]; then
    echo "✗ $SRC is only ${W}px wide — need ≥ 1024" >&2
    exit 1
  fi
fi

mkdir -p "$OUT"

# Inset ratio: the icon content takes 82% of the canvas, the rest is
# transparent padding — matches Apple HIG for app icons sitting next to first-
# party macOS apps in the Dock without looking oversized.
INSET="0.82"

resize() {
  local size="$1" out="$2"
  if ! command -v magick >/dev/null 2>&1; then
    echo "✗ magick (ImageMagick) required to apply HIG inset" >&2
    exit 1
  fi
  # Compute inner size as floor(size * INSET).
  local inner
  inner=$(awk -v s="$size" -v r="$INSET" 'BEGIN{ printf "%d", s*r }')
  # Resize the source to the inner size, then pad with transparent border to
  # the target canvas size, then force RGBA. One magick invocation handles all
  # of it.
  magick "$SRC" \
    -resize "${inner}x${inner}" \
    -background none -gravity center -extent "${size}x${size}" \
    -alpha set PNG32:"$out"
}

echo "▸ Generating Tauri bundle PNGs"
resize 32  "$OUT/32x32.png"
resize 128 "$OUT/128x128.png"
resize 256 "$OUT/128x128@2x.png"
resize 512 "$OUT/icon.png"

echo "▸ Generating Windows Store tiles"
resize 30  "$OUT/Square30x30Logo.png"
resize 44  "$OUT/Square44x44Logo.png"
resize 71  "$OUT/Square71x71Logo.png"
resize 89  "$OUT/Square89x89Logo.png"
resize 107 "$OUT/Square107x107Logo.png"
resize 142 "$OUT/Square142x142Logo.png"
resize 150 "$OUT/Square150x150Logo.png"
resize 284 "$OUT/Square284x284Logo.png"
resize 310 "$OUT/Square310x310Logo.png"
resize 50  "$OUT/StoreLogo.png"

# Apple-touch icon for the favicon HTML
resize 180 "public/logo-180.png"

# .icns — macOS only
if command -v iconutil >/dev/null 2>&1 && [ "$(uname -s)" = "Darwin" ]; then
  echo "▸ Generating icon.icns (macOS)"
  ICONSET="$(mktemp -d)/icon.iconset"
  mkdir -p "$ICONSET"
  resize 16  "$ICONSET/icon_16x16.png"
  resize 32  "$ICONSET/icon_16x16@2x.png"
  resize 32  "$ICONSET/icon_32x32.png"
  resize 64  "$ICONSET/icon_32x32@2x.png"
  resize 128 "$ICONSET/icon_128x128.png"
  resize 256 "$ICONSET/icon_128x128@2x.png"
  resize 256 "$ICONSET/icon_256x256.png"
  resize 512 "$ICONSET/icon_256x256@2x.png"
  resize 512 "$ICONSET/icon_512x512.png"
  resize 1024 "$ICONSET/icon_512x512@2x.png"
  iconutil -c icns -o "$OUT/icon.icns" "$ICONSET"
  rm -rf "$(dirname "$ICONSET")"
else
  echo "⚠ skipping icon.icns — not on macOS or iconutil missing"
fi

# .ico — multi-resolution
if command -v magick >/dev/null 2>&1; then
  echo "▸ Generating icon.ico (Windows)"
  magick "$SRC" \
    -define icon:auto-resize=16,32,48,64,128,256 \
    "$OUT/icon.ico"
else
  echo "⚠ skipping icon.ico — magick (ImageMagick) not installed"
fi

echo
echo "✓ Done. Files in $OUT/:"
ls -lh "$OUT" | grep -vE '^total|^\.' | awk '{printf "  %-32s %s\n", $9, $5}'
