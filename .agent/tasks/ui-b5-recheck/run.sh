set -eu
f=.agent/tasks/ui-b5-recheck
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/b5-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4735 PLAYWRIGHT_TEST_BACKEND_PORT=4635
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -30 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
 baseline) run baseline npm run game:build -- --mode closed-pilot ;;
 builds)
    run ordinary npm run game:build
    if grep -rilE --include="*.css" 'Woodland Alegreya|Woodland Nunito' web/dist/assets; then exit 1; fi
    run pilot npm run game:build -- --mode closed-pilot
    ;;
 before|after)
    mkdir "$r/$1"
    run "$1" node "$f/read.mjs" "$1" "$r/$1"
    ;;
 classic) run classic node "$f/classic.mjs" after ;;
 unit) run unit npm run game:test ;;
 browser)
    export PLAYWRIGHT_SPEC='{home-field-start-recovery,home-field-tutorial-pilot,home-field-arena,home-field-rewards,home-field-journal}.spec.js'
    export ARENA_SHOTS="$f/raw/arena" JOURNAL_SHOTS="$f/raw/journal" RECAP_OUTPUT="$r/rewards" NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    export TUTORIAL_CAPTURE_DIR="$r/browser"
    run browser npm run game:test:e2e ;;
 *) exit 1 ;;
esac
