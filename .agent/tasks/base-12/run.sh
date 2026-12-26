#!/bin/bash
set -eu
d=.agent/tasks/base-12
source .agent/tasks/base-8b/env.sh
export PLAYWRIGHT_TEST_BACKEND_PORT=23812 PLAYWRIGHT_TEST_FRONTEND_PORT=23912
export SQLITE_STORAGE=tmp/playwright-e2e-23812.sqlite
mkdir -p "$d/raw/tmp"
export TMPDIR="$PWD/$d/raw/tmp"
npx playwright test --config="$d/yard.config.js" "$@"
