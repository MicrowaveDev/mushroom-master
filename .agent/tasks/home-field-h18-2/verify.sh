#!/bin/bash
set -euo pipefail
d=.agent/tasks/home-field-h18-2
test "$(git rev-parse HEAD)" = 55e087a6fde7d8ffc5daae695b89683c4d0b1e22
test "$(git -C vendor/backpack-game-core rev-parse HEAD)" = ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2
test -z "$(git -C vendor/backpack-game-core status --porcelain)"
git diff --check
(cd "$d/core"; shasum -a 256 -c raw/proof-core.sha256)
(cd vendor/backpack-game-core; shasum -a 256 -c "../../$d/core/raw/reviewed-core.sha256")
cmp "$d/core/verdict-core.json" "$d/verdict-core.json"
if [[ "${1:-}" = --seal ]]; then
  {
    printf '%s\n' app/server/create-app.js app/server/services/window-frame-service.js \
      tests/game/home-field-wallet.spec.js tests/game/window-frames.test.js
    find "$d" -type f ! -path "$d/tmp/*" ! -path "$d/core/raw/round1/*" \
      ! -path "$d/raw/reviewed.sha256" ! -path "$d/verdict.json"
  } | LC_ALL=C sort | while read -r file; do shasum -a 256 "$file"; done > "$d/raw/reviewed.sha256"
fi
shasum -a 256 -c "$d/raw/reviewed.sha256" | awk '/: OK$/ { n++; next } { print } END { print n " files verified" }'
