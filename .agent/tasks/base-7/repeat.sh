#!/bin/bash
# BASE-6 short replay in a fresh clone only. Preserve prior evidence.
set -eu
d=.agent/tasks/base-6
out=.agent/tasks/base-7/raw/base6
source "$d/env.sh"
if [[ -e "$d/raw" || -e "$out" || -e "$SQLITE_STORAGE" ]]; then
  echo 'Requires fresh BASE-6 output paths and a free test database path.' >&2
  exit 1
fi
mkdir -p "$d/raw" tmp
node --test tests/game/home-field-*.test.js tests/game/home-base*.test.js >"$d/raw/unit.log" 2>&1
npx playwright test --config="$d/regression.config.js" -g 'earn mycelium|delayed unlock|edit and restore at 348|keyboard placement|lost response|stale tab|cancel an active approach|locked shortcut|walk to the estate and back at 390|local art, depth and Journal at 390|no simultaneous effects|missing or unreadable|home-field-(first|camera|movement|thalla).spec.js' >"$d/raw/regression.log" 2>&1
npx playwright test --config="$d/acceptance.config.js" >"$d/raw/acceptance.log" 2>&1
mkdir -p "$(dirname "$out")"
mv "$d/raw" "$out"
