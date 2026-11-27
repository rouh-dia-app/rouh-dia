#!/usr/bin/env bash
# Downloads the large third-party assets that are not stored in this repo.
set -euo pipefail
cd "$(dirname "$0")/../app/src/main"

# 1. Quran page fonts (QCF v1, King Fahd Complex glyphs), 604 pages + bismillah font
mkdir -p assets/www/fonts
BASE=https://cdn.jsdelivr.net/gh/nuqayah/qpc-fonts@master/mushaf-woff2
for i in $(seq -w 1 604); do
  f=QCF_P$(printf '%03d' $((10#$i))).woff2
  [ -s assets/www/fonts/$f ] || curl -fsSL "$BASE/$f" -o assets/www/fonts/$f
done
[ -s assets/www/fonts/QCF_BSML.woff2 ] || curl -fsSL "$BASE/QCF_BSML.woff2" -o assets/www/fonts/QCF_BSML.woff2

# 2. Ruqyah recitation bundled for offline use (17,692,707 bytes)
mkdir -p res/raw
if [ ! -s res/raw/ruqyah.mp3 ]; then
  curl -fsSL "https://archive.org/download/Roquia_23/Alroqyah_Mshary.mp3" -o res/raw/ruqyah.mp3
fi
echo "3e04f04481215ca4b9a283df6f393b1bf2660183bded03e17025c1d13c7944cd  res/raw/ruqyah.mp3" | sha256sum -c -
echo done
