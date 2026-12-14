#!/bin/bash
set -euo pipefail
f=.agent/tasks/ui-a3-recovery
r=$f/raw
test ! -e .env
test ! -e "$r/reviewed.sha256"
mkdir -p "$r" tmp
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/r2.sqlite" PLAYWRIGHT_TEST_BACKEND_PORT=4652 PLAYWRIGHT_TEST_FRONTEND_PORT=4752
run() {
  local log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -25 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
  before|after)
    run "$1-ordinary" npm run game:build
    run "$1-pilot" npm run game:build -- --mode closed-pilot
    sed 's@tmp/catalog-pilot/dist@tmp/closed-pilot/dist@g' .agent/tasks/field-catalog/check-build.mjs | node --input-type=module > "$r/$1-isolation.log"
    run "$1" node "$f/live.mjs" "$1" ;;
  unit) run unit npm run game:test ;;
  browser)
    export RECAP_OUTPUT="$PWD/$r/rewards" PLAYWRIGHT_SPEC=home-field-rewards.spec.js
    export NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    run browser npm run game:test:e2e ;;
esac
