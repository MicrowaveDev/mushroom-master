#!/bin/bash
set -euo pipefail
f=.agent/tasks/home-field-h18-3
r=$f/raw
test ! -e .env
test ! -e "$r/reviewed.sha256"
mkdir -p "$r" tmp
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/a3.sqlite" PLAYWRIGHT_TEST_BACKEND_PORT=4613 PLAYWRIGHT_TEST_FRONTEND_PORT=4713 FRAME_PORT=4813
if [ "$1" != after ] && [ "$1" != before ]; then export TMPDIR="$PWD/tmp"; fi
run() {
  local log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -30 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
  before) run before-build npm run game:build -- --mode closed-pilot
          run before node "$f/live.mjs" before ;;
  builds) run ordinary npm run game:build
          if grep -rilE 'recap-trim|windowFrames|mushroom_edge|\.recap-frame|Грибная кромка' web/dist/assets; then exit 1; fi
          test -z "$(find web/dist/assets -name '[ABC]-*.png' -o -name 'RecapFrame*')"
          run pilot npm run game:build -- --mode closed-pilot
          sed "s@tmp/catalog-pilot/dist@tmp/closed-pilot/dist@g" .agent/tasks/field-catalog/check-build.mjs | node --input-type=module > "$r/catalog.log"
          for art in A B C; do cmp "web/src/home-field/woodland/frames/$art.png" tmp/closed-pilot/dist/assets/"$art"-*.png; done ;;
  after) run after node "$f/live.mjs" after ;;
  focused) run focused node --test tests/game/window-frames.test.js ;;
  unit) run unit npm run game:test ;;
  browser)
    export RECAP_OUTPUT="$PWD/$r/rewards" FIELD_WALLET_OUTPUT="$PWD/$r/wallet"
    export PLAYWRIGHT_SPEC='{home-field-rewards,home-field-wallet,wallet-purchase-ui,home-field-frame,home-field-surfaces}.spec.js'
    export NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    run browser npm run game:test:e2e ;;
esac
