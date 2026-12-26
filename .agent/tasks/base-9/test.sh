set -eu
d=.agent/tasks/base-9
source "$d/env.sh"
out="$d/raw"
if [ "${1:-}" = pilot ]; then
  shift
  export HOME_BASE_ART=0 HOME_BASE_FOREST=0
  out="$out/pilot"
fi
mkdir -p "$out"
npx playwright test --config=tests/game/playwright.config.js --retries=0 --output="$out/results" tests/game/home-base-editor.spec.js "$@" > "$out/editor.log" 2>&1
