set -eu
f=.agent/tasks/ui-c1
r=$f/raw
test ! -e "$r/reviewed.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4721 PLAYWRIGHT_TEST_BACKEND_PORT=4621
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
      if grep -rilE 'Woodland Alegreya|Woodland Nunito|woodland-target|hud-heading|hud-copy|journal-score' web/dist/assets; then exit 1; fi
    fi
    run "$1-build" npm run game:build -- --mode closed-pilot
    run "$1" node "$f/read.mjs" "$1" ;;
  unit) run unit npm run game:test ;;
  browser)
    export JOURNAL_SHOTS=$r/flow PLAYWRIGHT_SPEC='{home-field-journal,home-field-navigation,home-field-windows,home-field-surfaces}.spec.js'
    run browser npm run game:test:e2e
    mkdir -p "$r/menu"
    cp .agent/tasks/home-field-h3/raw/navigation/*-menu.* "$r/menu/" ;;
esac
