set -eu
f=.agent/tasks/ui-c2-recovery
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/r1-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4751 PLAYWRIGHT_TEST_BACKEND_PORT=4651
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -30 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
 builds)
    run ordinary npm run game:build
    if grep -rilE 'Woodland Alegreya|Woodland Nunito|woodland-target|hud-heading|hud-copy|journal-score' web/dist/assets; then exit 1; fi
    run pilot npm run game:build -- --mode closed-pilot ;;
 before|after)
    mkdir "$r/$1"
    run "$1" node "$f/read.mjs" "$1" "$r/$1"
    if [ "$1" = after ]; then run classic node "$f/classic.mjs" after; fi ;;
 unit) run unit npm run game:test ;;
 browser)
    export PLAYWRIGHT_SPEC='{home-field-controls,home-field-playable,home-field-recovery,home-field-start-recovery}.spec.js'
    staging=tmp/r1-$1
    mkdir "$staging"
    cp -cR app tests package.json "$staging/"
    mkdir "$staging/web"
    cp -cR web/src web/*.js web/*.html "$staging/web/"
    for dir in node_modules vendor docs wiki data src web/public; do ln -s "$PWD/$dir" "$staging/$dir"; done
    cd "$staging"
    run "$1" npm run game:test:e2e ;;
 *) exit 1 ;;
esac
