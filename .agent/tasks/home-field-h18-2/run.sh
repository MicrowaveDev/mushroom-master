#!/bin/bash
set -euo pipefail
test ! -e .env
d="$PWD/.agent/tasks/home-field-h18-2"
mkdir -p "$d/tmp" "$d/raw"
export TMPDIR="$d/tmp" DATABASE_URL='' SQLITE_STORAGE="$d/tmp/a2.sqlite"
export PLAYWRIGHT_TEST_FRONTEND_PORT=4712 PLAYWRIGHT_TEST_BACKEND_PORT=4612 FRAME_PORT=4812
export FIELD_WALLET_OUTPUT="$d/raw/wallet"
run() {
  local log="$d/raw/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -45 "$log"; exit 1; }
  echo PASS "$log"
  tail -7 "$log"
}
case "$1" in
 check) run core-check npm run game:core:check ;;
 builds) run ordinary npm run game:build
         run pilot npm run game:build -- --mode closed-pilot ;;
 focused) run focused node --test tests/game/window-frames.test.js ;;
 restart) export SQLITE_STORAGE="$(mktemp -d "$d/tmp/restart.XXXXXX")/disk.sqlite"
          run start node "$d/restart.mjs" start
          run resume node "$d/restart.mjs" resume ;;
 unit) run unit npm run game:test ;;
 browser) export PLAYWRIGHT_SPEC='{home-field-wallet,wallet-purchase-ui,home-field-frame}.spec.js'
          run browser npm run game:test:e2e ;;
esac
