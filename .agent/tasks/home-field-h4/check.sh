set -euo pipefail
f=.agent/tasks/home-field-h4
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4393 PLAYWRIGHT_TEST_BACKEND_PORT=3393
run() {
 local log="$r/$1.log"
 shift
 "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before|design|after|trace)
 run "$1" node "$f/study.mjs" "$1"
 cp -R tmp/modes "$r/$1";;
unit) run unit npm run game:test;;
squad)
 export PLAYWRIGHT_SPEC=home-field-squad.spec.js
 run squad-final npm run game:test:e2e
 cp -R "$f/raw/frames" "$r/";;
navigation)
 export PLAYWRIGHT_SPEC=home-field-navigation.spec.js
 run navigation npm run game:test:e2e
 cp -R .agent/tasks/home-field-h3/raw/navigation "$r/navigation-final";;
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
