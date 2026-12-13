#!/usr/bin/env bash
set -eu
[[ "$PWD" = */c2hud.* && ! -e .env ]]
f=.agent/tasks/ui-c2-panel
r=$PWD/$f/raw
test ! -f "$r/reviewed.sha256"
mkdir -p "$r/after" tmp
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/panel.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4587 PLAYWRIGHT_TEST_BACKEND_PORT=3587
case "$1" in
 visual)
 npm run game:build -- --mode closed-pilot > "$r/pilot.log" 2>&1
 npm run game:build > "$r/ordinary.log" 2>&1
 if grep -rilE 'Alegreya|Nunito|field-hud.css|Mushroom Edge' web/dist/assets web/dist/index.html; then exit 1; fi
 node "$f/read.mjs" after "$r/after" > "$r/after.log" 2>&1 ;;
 browser)
 export PLAYWRIGHT_SPEC='{home-field-controls,home-field-navigation,home-field-camera,home-field-first,home-field-playable,home-field-community,home-field-audit}.spec.js'
 npm run game:test:e2e > "$r/browser.log" 2>&1 ;;
 unit) npm run game:test > "$r/unit.log" 2>&1 ;;
 *) exit 1 ;;
esac
