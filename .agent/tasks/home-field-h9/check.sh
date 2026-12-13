set -euo pipefail
f=.agent/tasks/home-field-h9
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
if [[ $1 == before ]]; then
  git archive f1938d6a74b44d445dced0fa7ee8b663165c4841 web/src | tar -xf - -C "$w"
fi
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4387 PLAYWRIGHT_TEST_BACKEND_PORT=3387
run() {
 local log="$r/$1.log"
 shift
 env -i PATH="$PATH" HOME="$HOME" SQLITE_STORAGE="$SQLITE_STORAGE" PLAYWRIGHT_TEST_FRONTEND_PORT="$PLAYWRIGHT_TEST_FRONTEND_PORT" PLAYWRIGHT_TEST_BACKEND_PORT="$PLAYWRIGHT_TEST_BACKEND_PORT" PLAYWRIGHT_SPEC="${PLAYWRIGHT_SPEC:-}" VITE_BACKEND_ORIGIN="${VITE_BACKEND_ORIGIN:-}" "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before|draft)
 trap 'mkdir -p "$r/$1"; if [ -d tmp/modes ]; then cp -R tmp/modes/ "$r/$1/"; fi; rm -rf "$w"' EXIT
 run "$1" node "$f/modes.mjs" "$1";;
unit) run unit npm run game:test;;
workshop)
 export PLAYWRIGHT_SPEC=home-field-workshop.spec.js
 run workshop npm run game:test:e2e
 mkdir -p "$r/workshop"; cp -R "$f/raw/frames/" "$r/workshop/";;
classic)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4391 PLAYWRIGHT_TEST_BACKEND_PORT=3391
 export PLAYWRIGHT_SPEC='{solo-run,fusion-ui,challenge-run,coverage-gaps}.spec.js'
 run classic npm run game:test:e2e;;
book)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4397 PLAYWRIGHT_TEST_BACKEND_PORT=3397
 export PLAYWRIGHT_SPEC=home-field-book.spec.js
 run book npm run game:test:e2e
 mkdir -p "$r/book"; cp -R .agent/tasks/home-field-h7/raw/frames/ "$r/book/";;
browser)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4392 PLAYWRIGHT_TEST_BACKEND_PORT=3392
 export PLAYWRIGHT_SPEC='{home-field-playable,home-field-navigation,home-field-squad,home-field-windows}.spec.js'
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
