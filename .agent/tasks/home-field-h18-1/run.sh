set -eu
test ! -e .env
f=.agent/tasks/home-field-h18-1
r=$f/raw
test ! -e "$r/reviewed.sha256"
mkdir -p "$r" tmp
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/a1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4711 PLAYWRIGHT_TEST_BACKEND_PORT=4611
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -35 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
 before) run before node "$f/before.mjs" ;;
 builds)
 run ordinary npm run game:build
 ! grep -rilE 'Woodland Alegreya|Woodland Nunito|Mushroom Edge|recap-fitting' web/dist/assets > "$r/ordinary-match.log"
 test ! -s "$r/ordinary-match.log"
 run pilot npm run game:build -- --mode closed-pilot
 ! grep -rilE 'recap-fitting|recap-trim|frame-study' tmp/closed-pilot/dist/assets > "$r/pilot-match.log"
 test ! -s "$r/pilot-match.log"
 run isolation node "$f/isolation.mjs" ;;
 unit) run unit npm run game:test ;;
 followup)
 export PLAYWRIGHT_SPEC='{home-field-entry,home-field-surfaces}.spec.js'
 run followup npm run game:test:e2e ;;
 browser)
 export PLAYWRIGHT_SPEC='{home-field-entry,home-field-rewards,home-field-wallet,home-field-navigation,home-field-frame}.spec.js'
 export FRAME_OUTPUT="$PWD/$r/after"
 run browser npm run game:test:e2e ;;
esac
