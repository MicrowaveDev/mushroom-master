set -euo pipefail
f=.agent/tasks/home-field-h12
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
if [[ $1 == before ]]; then
  rm -rf "$w/web/src"
  git archive efb35275fdba4de6bdcf2d5061a14eb913e175ea web/src | tar -xf - -C "$w"
fi
cd "$w"
test ! -e .env
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4384 PLAYWRIGHT_TEST_BACKEND_PORT=3384
run() {
 local log="$r/$1.log"
 shift
 env -i VITE_REPLAY_AUTOPLAY_MS="${VITE_REPLAY_AUTOPLAY_MS:-320}" VITE_REPLAY_AUTOPLAY_FAST_MS="${VITE_REPLAY_AUTOPLAY_FAST_MS:-180}" PATH="$PATH" HOME="$HOME" SQLITE_STORAGE="$SQLITE_STORAGE" PLAYWRIGHT_TEST_FRONTEND_PORT="$PLAYWRIGHT_TEST_FRONTEND_PORT" PLAYWRIGHT_TEST_BACKEND_PORT="$PLAYWRIGHT_TEST_BACKEND_PORT" PLAYWRIGHT_SPEC="${PLAYWRIGHT_SPEC:-}" VITE_BACKEND_ORIGIN="${VITE_BACKEND_ORIGIN:-}" "$@" >"$log" 2>&1 || { tail -60 "$log"; exit 1; }
 echo PASS "$log"
}
case "$1" in
before|draft)
 phase=$1; trap 'mkdir -p "$r/$phase"; if [ -d tmp/modes ]; then cp -R tmp/modes/ "$r/$phase/"; fi; rm -rf "$w"' EXIT
 run "$1" node "$f/modes.mjs" "$1";;
unit) run unit npm run game:test;;
entry) export PLAYWRIGHT_TEST_FRONTEND_PORT=4392 PLAYWRIGHT_TEST_BACKEND_PORT=3392 PLAYWRIGHT_SPEC=home-field-entry.spec.js; trap 'mkdir -p "$r/entry"; cp -R "$f/raw/frames/" "$r/entry/"; rm -rf "$w"' EXIT; run entry npm run game:test:e2e;;
classic) export PLAYWRIGHT_TEST_FRONTEND_PORT=4386 PLAYWRIGHT_TEST_BACKEND_PORT=3386 PLAYWRIGHT_SPEC="{google-auth,coverage-gaps,screenshots,solo-run}.spec.js"; run classic npm run game:test:e2e;;
field) export PLAYWRIGHT_TEST_FRONTEND_PORT=4387 PLAYWRIGHT_TEST_BACKEND_PORT=3387 PLAYWRIGHT_SPEC="{home-field-squad,home-field-playable,home-field-workshop}.spec.js"; run field npm run game:test:e2e;;
build)
 export VITE_BACKEND_ORIGIN=http://127.0.0.1:3398
 run build npm run game:build
 test -z "$(find web/dist/assets -name 'mountField-*')"
 run pilot npm run game:build -- --mode closed-pilot
 run modes node "$f/modes.mjs"
 mkdir -p "$r/pilot"; cp -R tmp/modes/ "$r/pilot/";;
esac
