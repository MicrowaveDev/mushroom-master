#!/bin/bash
set -euo pipefail
d=.agent/tasks/grass-c1
source .agent/tasks/base-8b/env.sh
export PLAYWRIGHT_TEST_BACKEND_PORT=23812 PLAYWRIGHT_TEST_FRONTEND_PORT=23912
export SQLITE_STORAGE=tmp/playwright-e2e-23812.sqlite
mkdir -p "$d/raw/tmp"
export TMPDIR="$PWD/$d/raw/tmp"
# BASE-12 writes relative to its .spec.js. Keep its saved proofs intact.
test ! -e "$d/yard.spec.js"
cp .agent/tasks/base-12/yard.spec.js "$d/yard.spec.js"
trap 'unlink "$d/yard.spec.js"' EXIT
npx playwright test --config="$d/grass.config.js" "$@"
