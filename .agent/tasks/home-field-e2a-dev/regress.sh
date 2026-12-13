#!/bin/bash
set -eu
# From mushroom-master. Only redirect the hardcoded report directories.
copies=()
trap 'rm -f "${copies[@]}"' EXIT
for name in lifecycle camera movement controls playable preview; do
  copy=tests/game/e2adev-$name.spec.js
  test ! -e "$copy"
  copies+=("$copy")
  sed -E "s@\.agent/tasks/[^/]+/raw@.agent/tasks/home-field-e2a-dev/raw/regression/$name@g" "tests/game/home-field-$name.spec.js" > "$copy"
done
PLAYWRIGHT_SPEC='e2adev-*.spec.js' npm run game:test:e2e
# Keep local PNGs and sidecars under the repository's ignored screenshots root.
raw=.agent/tasks/home-field-e2a-dev/raw
for dir in "$raw"/regression/*/screenshots; do
  dest="$raw/screenshots/regression/$(basename "$(dirname "$dir")")"
  mkdir -p "$dest"
  cp -R "$dir/." "$dest/"
  rm -r "$dir"
done
