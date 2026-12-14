set -eu
f=.agent/tasks/ui-c6
r=$PWD/$f/raw
test ! -e .env && test ! -f "$r/reviewed.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/c6-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4726 PLAYWRIGHT_TEST_BACKEND_PORT=4626
run(){ name=$1; shift; "$@" >"$r/$name.log" 2>&1 || { tail -25 "$r/$name.log";exit 1; }; echo PASS "$name"; }
case "$1" in
build) run ordinary npm run game:build; run pilot npm run game:build -- --mode closed-pilot; run unit npm run game:test;;
browser)
 export PLAYWRIGHT_SPEC='{home-field-community-pilot,home-field-tutorial-pilot,home-field-wallet,home-field-squad,home-field-arena,home-field-journal}.spec.js'
 export NODE_OPTIONS="--require=$PWD/$f/select.cjs" JOURNAL_SHOTS=$f/raw/journal ARENA_SHOTS=$f/raw/arena FIELD_WALLET_OUTPUT=$r/wallet SQUAD_CAPTURE_DIR=$r/squad TUTORIAL_CAPTURE_DIR=$r/tutorial COMMUNITY_CAPTURE_DIR=$r/community
 run browser npm run game:test:e2e;;
esac
