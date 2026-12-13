set -euo pipefail
f=.agent/tasks/home-field-h8
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4398 PLAYWRIGHT_TEST_BACKEND_PORT=3396
run() {
 local log="$r/$1.log"
 shift
 env -i PATH="$PATH" HOME="$HOME" SQLITE_STORAGE="$SQLITE_STORAGE" PLAYWRIGHT_TEST_FRONTEND_PORT="$PLAYWRIGHT_TEST_FRONTEND_PORT" PLAYWRIGHT_TEST_BACKEND_PORT="$PLAYWRIGHT_TEST_BACKEND_PORT" PLAYWRIGHT_SPEC="${PLAYWRIGHT_SPEC:-}" VITE_BACKEND_ORIGIN="${VITE_BACKEND_ORIGIN:-}" "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before)
 run before node "$f/modes.mjs" before
 cp -R tmp/modes "$r/$1";;
unit) run unit npm run game:test;;
wallet)
 export PLAYWRIGHT_SPEC=home-field-wallet.spec.js
 run verified npm run game:test:e2e
 mkdir -p "$r/frames"; cp -R "$f/raw/frames/" "$r/frames/";;
classic)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4391 PLAYWRIGHT_TEST_BACKEND_PORT=3391
 export PLAYWRIGHT_SPEC='wallet-purchase-ui.spec.js'
 run classic npm run game:test:e2e;;
browser)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4392 PLAYWRIGHT_TEST_BACKEND_PORT=3392
 export PLAYWRIGHT_SPEC='{home-field-navigation,home-field-squad,home-field-windows}.spec.js'
 run browser npm run game:test:e2e
 mkdir -p "$r/navigation"; cp -R .agent/tasks/home-field-h3/raw/navigation/ "$r/navigation/"
 mkdir -p "$r/windows"; cp -R .agent/tasks/home-field-h2/raw/windows/ "$r/windows/";;
build)
 export VITE_BACKEND_ORIGIN=http://127.0.0.1:3398
 run build npm run game:build
 test -z "$(find web/dist/assets -name 'mountField-*')"
 run pilot npm run game:build -- --mode closed-pilot
 run modes node "$f/modes.mjs"
 mkdir -p "$r/pilot"; cp -R tmp/modes/ "$r/pilot/";;
esac
