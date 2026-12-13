set -eu
f=.agent/tasks/ui-b1
r=$f/raw
test ! -e "$r/reviewed.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4731 PLAYWRIGHT_TEST_BACKEND_PORT=4631
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -25 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
  before|after)
    test ! -e "$r/$1"
    if [ "$1" = after ]; then
      run ordinary npm run game:build
      if grep -rilE 'Woodland Alegreya|Woodland Nunito|woodland-target|hud-heading|hud-copy' web/dist/assets; then exit 1; fi
    fi
    run "$1-build" npm run game:build -- --mode closed-pilot
    run "$1" node "$f/read.mjs" "$1" ;;
  unit) run unit npm run game:test ;;
  browser|book)
    export PLAYWRIGHT_SPEC='{home-field-surfaces,home-field-workshop,home-field-rewards,home-field-entry,home-field-book}.spec.js'
    if [ "$1" = book ]; then export PLAYWRIGHT_SPEC=home-field-book.spec.js; fi
    export B1_ROOT="$PWD" NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    run "$1" npm run game:test:e2e ;;
esac
