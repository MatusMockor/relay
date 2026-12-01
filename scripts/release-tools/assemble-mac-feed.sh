#!/usr/bin/env bash
set -euo pipefail

artifacts="${1:?usage: scripts/release-tools/assemble-mac-feed.sh <artifacts-dir> <feed-dir> <version>}"
feed="${2:?usage: scripts/release-tools/assemble-mac-feed.sh <artifacts-dir> <feed-dir> <version>}"
version="${3:?usage: scripts/release-tools/assemble-mac-feed.sh <artifacts-dir> <feed-dir> <version>}"
here="$(cd "$(dirname "$0")" && pwd)"
mac="$artifacts/mac-arm64"
name="relay-$version-arm64-mac"
files=("$name.dmg" "$name.zip" "$name.zip.blockmap" latest-mac.yml)

for file in "${files[@]}"; do
  [ -f "$mac/$file" ] || { echo "missing $mac/$file" >&2; exit 1; }
done
for artifact in "$artifacts"/mac-*; do
  [ "$artifact" = "$mac" ] || { echo "unexpected macOS artifact $artifact, only mac-arm64 is shipped" >&2; exit 1; }
done
unexpected="$(find "$mac" -type f \( -name '*.zip' -o -name '*.dmg' -o -name '*.blockmap' \) \
  ! -name "$name.dmg" ! -name "$name.zip" ! -name "$name.zip.blockmap")"
[ -z "$unexpected" ] || { echo "unexpected macOS files: $unexpected" >&2; exit 1; }

mkdir -p "$feed"
for file in "${files[@]}"; do
  cp "$mac/$file" "$feed/"
done
node "$here/verify-feed.ts" "$feed/latest-mac.yml" "$version"
