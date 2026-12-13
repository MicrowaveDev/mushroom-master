set -euo pipefail
f=.agent/tasks/home-field-h6
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4397 PLAYWRIGHT_TEST_BACKEND_PORT=3397
run() {
 local log="$r/$1.log"
 shift
 "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before|stress)
 if [ "$1" = stress ]; then run stress node "$f/stress.mjs"; else run before node "$f/modes.mjs" before; fi
 cp -R tmp/modes "$r/$1";;
unit) run unit npm run game:test;;
community)
 export PLAYWRIGHT_SPEC=home-field-community.spec.js
 run verified npm run game:test:e2e
 cp -R "$f/raw/frames" "$r/";;
classic)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4391 PLAYWRIGHT_TEST_BACKEND_PORT=3391
 export PLAYWRIGHT_SPEC='{coverage-gaps,challenge-run}.spec.js'
 run classic npm run game:test:e2e;;
browser)
 export PLAYWRIGHT_TEST_FRONTEND_PORT=4392 PLAYWRIGHT_TEST_BACKEND_PORT=3392
 export PLAYWRIGHT_SPEC='{home-field-navigation,home-field-windows,home-field-controls,home-field-first,home-field-recovery,home-field-camera,home-field-playable}.spec.js'
 run browser npm run game:test:e2e
 cp -R .agent/tasks/home-field-h3/raw/navigation "$r/"
 cp -R .agent/tasks/home-field-h2/raw/windows "$r/";;
build)
 export VITE_BACKEND_ORIGIN=http://127.0.0.1:3398
 run build npm run game:build
 test -z "$(find web/dist/assets -name 'mountField-*')"
 run pilot npm run game:build -- --mode closed-pilot
 run modes node "$f/modes.mjs"
 cp -R tmp/modes "$r/pilot";;
esac
