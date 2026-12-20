#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
source="$root/assets/icon.svg"
out="$root/public/icon"

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "rsvg-convertが見つからない（librsvgを入れる）" >&2
  exit 1
fi

mkdir -p "$out"
for size in 16 32 48 128; do
  rsvg-convert --width "$size" --height "$size" "$source" --output "$out/$size.png"
done
echo "アイコンをpublic/iconに書き出した"
