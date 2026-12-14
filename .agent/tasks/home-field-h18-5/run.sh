set -eu
f=.agent/tasks/home-field-h18-5
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
mkdir -p tmp "$r"
export FRAME_PORT=4815 TMPDIR="$PWD/tmp" DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/a5-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4715 PLAYWRIGHT_TEST_BACKEND_PORT=4615
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -30 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
 builds)
    run ordinary npm run game:build
    run pilot npm run game:build -- --mode closed-pilot
    if [ ! -e tmp/catalog-pilot ]; then ln -s closed-pilot tmp/catalog-pilot; fi
    run catalog node .agent/tasks/field-catalog/check-build.mjs
    if grep -rilE 'frame-fitting|frame.mushroom_edge|frame-action|Рамка окна итогов' web/dist/assets; then exit 1; fi
    for art in A B C; do cmp "web/src/home-field/woodland/frames/$art.png" tmp/closed-pilot/dist/assets/"$art"-*.png; done ;;
 after) run after node "$f/live.mjs" after; run classic node "$f/classic.mjs" after ;;
 devices) run devices node "$f/devices.mjs" ;;
 repeat) export PLAYWRIGHT_SPEC=home-field-frame.spec.js NODE_OPTIONS="--require=$PWD/$f/local.cjs"; run repeat npm run game:test:e2e ;;
 recap) run recap node "$f/recap.mjs" after ;;
 core) run core npm --prefix vendor/backpack-game-core test ;;
 frames) run frames node --test tests/game/window-frames.test.js ;;
 unit) run unit npm run game:test ;;
 browser)
    export PLAYWRIGHT_SPEC='{home-field-wallet,home-field-squad,home-field-navigation,home-field-rewards,wallet-purchase-ui,home-field-frame}.spec.js'
    export RECAP_OUTPUT="$r/rewards" SQUAD_CAPTURE_DIR="$r/squad" FIELD_WALLET_OUTPUT="$r/wallet" FIELD_NAV_OUTPUT="$r/navigation"
    export NODE_OPTIONS="--require=$PWD/$f/local.cjs"
    run browser npm run game:test:e2e ;;
esac
