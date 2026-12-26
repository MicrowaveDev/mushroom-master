#!/bin/bash
# From the isolated clone root, no other test server on 23809/23909.
set -eu
d=.agent/tasks/base-6
source "$d/env.sh"
export PUPPETEER_EXECUTABLE_PATH="$HOME/Library/Caches/ms-playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
BASE6_DEMO=1 npx playwright test --config="$d/acceptance.config.js" --headed --output=tmp/base6-demo
