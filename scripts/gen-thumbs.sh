#!/usr/bin/env bash
# Small copies of the character art for avatar circles and lists (src/assets/art/thumbs): about a fifth of the bytes.
# Re-run after changing src/assets/art/chars or the wearable items. Needs ImageMagick.
set -euo pipefail
cd "$(dirname "$0")/../src/assets/art"
mkdir -p thumbs
for mood in idle happy cheer sad; do
  for f in chars/c*-"$mood".webp; do convert "$f" -resize x288 -quality 78 -define webp:method=6 "thumbs/$(basename "$f")" & done
  wait
done
for id in hearts hoops studs specs shades phones-l phones-r phones-band cap beanie crown bow; do
  convert "items/$id.webp" -resize '128x128>' -quality 80 -define webp:method=6 "thumbs/$id.webp" &
done
wait
