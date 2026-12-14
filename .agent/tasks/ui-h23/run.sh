set -eu
f=.agent/tasks/ui-h23
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/h23-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4763 PLAYWRIGHT_TEST_BACKEND_PORT=4663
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
 windows-*) run "$1" node "$f/windows.mjs" "${1#windows-}" ;;
 classic) run classic node "$f/classic.mjs" after ;;
 levels)
    run levels node "$f/levels.mjs"
    for i in {1..30};do
      run "level-$i" node --test --test-name-pattern='solo run shop includes character item at level 5|character item appears in all three solo offer phases' tests/game/round-resolution.test.js
      grep -q '^# pass 2$' "$r/level-$i.log"
    done ;;
 unit) run unit npm run game:test ;;
 browser|target)
    export FIELD_NAV_OUTPUT=$r/nav WORKSHOP_OUTPUT=$r/workshop COMMUNITY_CAPTURE_DIR=$r/community FIELD_WALLET_OUTPUT=$r/wallet SQUAD_CAPTURE_DIR=$r/squad FRAME_PORT=4863
    export PLAYWRIGHT_SPEC='{home-field-community-pilot,home-field-navigation,home-field-squad,home-field-wallet,home-field-frame,home-field-workshop,home-field-start-recovery,home-field-tutorial-pilot,home-field-arena,home-field-rewards,home-field-journal}.spec.js'
    export ARENA_SHOTS="$f/raw/arena" JOURNAL_SHOTS="$f/raw/journal" RECAP_OUTPUT="$r/rewards" NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    export TUTORIAL_CAPTURE_DIR="$r/browser"
    if [ "$1" = target ];then export PLAYWRIGHT_SPEC='{home-field-tutorial-pilot,home-field-workshop,home-field-start-recovery,home-field-navigation}.spec.js';fi
    run "$1" npm run game:test:e2e ;;
 *) exit 1 ;;
esac
