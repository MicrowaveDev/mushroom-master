#!/bin/bash
# Run from the game root with 23810 and 23910 free.
set -eu
d=.agent/tasks/base-7
source "$d/env.sh"
if [[ "${1:-}" == "--check" ]]; then
  BASE7_CHECK=1 npx playwright test --config="$d/shop.config.js" -g '390 row 1' --output=.agent/tasks/base-7/raw/check
  exit
fi
export PUPPETEER_EXECUTABLE_PATH="$HOME/Library/Caches/ms-playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
echo "Local test account, five simulated spores. Preview, buy, then place. Resume ends the demo."
BASE7_DEMO=1 npx playwright test --config="$d/shop.config.js" -g '390 row 1' --headed --output=.agent/tasks/base-7/raw/demo
