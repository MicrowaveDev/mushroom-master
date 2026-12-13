set -euo pipefail
f=.agent/tasks/home-field-h6-fix
r="$PWD/$f/raw"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/" 2>/dev/null || true
if [[ $1 == before ]]; then
  rm -rf "$w/web/src"
  git archive b14ddac4088815833a56fefa37f65c5bc2bc3fce web/src | tar -xf - -C "$w"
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
before|build)
 phase=$1
 trap 'mkdir -p "$r/$phase"; if [ -d "$f/raw/frames" ]; then cp -R "$f/raw/frames/" "$r/$phase/"; fi; rm -rf "$w"' EXIT
 run "$phase-ordinary" npm run game:build
 run "$phase-pilot" npm run game:build -- --mode closed-pilot
 run "$phase" node "$f/measure.mjs" "$phase";;
unit) run unit npm run game:test;;
session) export PLAYWRIGHT_SPEC="{session-recovery,home-field-community,home-field-tutorial}.spec.js"; run session npm run game:test:e2e;;
classic) export PLAYWRIGHT_TEST_FRONTEND_PORT=4386 PLAYWRIGHT_TEST_BACKEND_PORT=3386 PLAYWRIGHT_SPEC="{google-auth,coverage-gaps,challenge-run}.spec.js"; run classic npm run game:test:e2e;;
field) export PLAYWRIGHT_TEST_FRONTEND_PORT=4387 PLAYWRIGHT_TEST_BACKEND_PORT=3387 PLAYWRIGHT_SPEC="{home-field-entry,home-field-workshop,home-field-windows,home-field-navigation,home-field-book,home-field-controls,home-field-camera}.spec.js"; run field npm run game:test:e2e;;
esac
