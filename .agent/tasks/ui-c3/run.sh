set -eu
f=.agent/tasks/ui-c3
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/c3-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4723 PLAYWRIGHT_TEST_BACKEND_PORT=4623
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
    if grep -rilE --include="*.css" 'Woodland Alegreya|Woodland Nunito|squad-preview{' web/dist/assets; then exit 1; fi
    run pilot npm run game:build -- --mode closed-pilot
    if [ ! -e tmp/catalog-pilot ]; then ln -s closed-pilot tmp/catalog-pilot; fi
    run catalog node .agent/tasks/field-catalog/check-build.mjs
    run notes node --test "$f/notes.test.js" ;;
 before|after)
    mkdir "$r/$1"
    run "$1" node "$f/read.mjs" "$1" "$r/$1"
    if [ "$1" = after ]; then run classic node "$f/classic.mjs" after; fi ;;
 unit) run unit npm run game:test ;;
 browser)
    export PLAYWRIGHT_SPEC=home-field-squad.spec.js
    export SQUAD_CAPTURE_DIR="$r/browser"
    run browser npm run game:test:e2e ;;
 *) exit 1 ;;
esac
