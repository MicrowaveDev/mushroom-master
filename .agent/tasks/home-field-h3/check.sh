set -euo pipefail
f=.agent/tasks/home-field-h3
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4386 PLAYWRIGHT_TEST_BACKEND_PORT=3386
run() {
 local log="$r/$1.log"
 shift
 "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before)
 test ! -e "$r/before"
 PLAYWRIGHT_SPEC=home-field-controls.spec.js run before npm run game:test:e2e
 cp -R .agent/tasks/home-field-g3/raw/controls "$r/before";;
core)
 cd vendor/backpack-game-core
 run core npm test
 run pack npm pack --dry-run;;
navigation)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4385 PLAYWRIGHT_TEST_BACKEND_PORT=3385 PLAYWRIGHT_SPEC=home-field-navigation.spec.js
 run navigation npm run game:test:e2e
 cp -R "$f/raw/navigation" "$r/";;
windows|field)
 if [[ "$1" = field ]]; then
   export PLAYWRIGHT_SPEC='home-field-{controls,first,effects,thalla,movement,lifecycle,playable,recovery,camera,audit}.spec.js'
 else
   export PLAYWRIGHT_TEST_FRONTEND_PORT=4387 PLAYWRIGHT_TEST_BACKEND_PORT=3387
   export PLAYWRIGHT_SPEC='{home-field-windows,wallet-purchase-ui,shared-social-catalog-pages}.spec.js'
 fi
 run "$1" npm run game:test:e2e
 if [[ "$1" = windows ]]; then cp -R .agent/tasks/home-field-h2/raw/windows "$r/"; fi;;

unit) run unit npm run game:test;;
build)
 export VITE_BACKEND_ORIGIN=http://127.0.0.1:3398
 run build npm run game:build
 test -z "$(find web/dist/assets -name 'mountField-*')"
 run pilot npm run game:build -- --mode closed-pilot
 run modes node "$f/modes.mjs"
 cp -R tmp/modes "$r/";;
esac
