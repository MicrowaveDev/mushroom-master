#!/bin/bash
set -euo pipefail
d="$PWD/.agent/tasks/home-field-h18-2"
mkdir -p "$d/tmp" "$d/raw"
export TMPDIR="$d/tmp"
cd vendor/backpack-game-core
test "$(git rev-parse HEAD)" = 7b832090a98b0f5f401b92b90a02312eef62e869
git diff --check
git ls-files --modified --others --exclude-standard | LC_ALL=C sort -u | xargs shasum -a 256 > "$d/raw/reviewed-core.sha256"
node --test tests/window-frames.test.js > "$d/raw/focused.log"
npm test > "$d/raw/test.log" 2>&1
npm pack --dry-run > "$d/raw/pack.log" 2>&1
grep window-frames "$d/raw/pack.log"
tail -9 "$d/raw/test.log"
shasum -a 256 -c "$d/raw/reviewed-core.sha256"
