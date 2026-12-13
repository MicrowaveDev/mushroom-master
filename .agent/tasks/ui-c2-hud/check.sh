#!/usr/bin/env bash
set -euo pipefail
f=.agent/tasks/ui-c2-hud
r=$PWD/$f/raw
job=${1:?before or after}
[[ "$job" == before || "$job" == after ]]
test ! -e "$r/reviewed.sha256"
w=$(mktemp -d /tmp/c2hud.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp" "$r/$job"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/"
if [[ $job == before ]]; then
 git archive 7e78cc9 web/src web/vite.config.js web/home-field-pilot.js | tar -xf - -C "$w"
fi
cd "$w"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4587 PLAYWRIGHT_TEST_BACKEND_PORT=3587
run() {
 local log=$r/$1.log
 shift
 "$@" >"$log" 2>&1 || { tail -22 "$log"; exit 1; }
 echo PASS "$log"
}
run "$job-build" npm run game:build -- --mode closed-pilot
run "$job" node "$f/read.mjs" "$job" "$r/$job"
if [[ "$job" == after && -z ${VISUAL_ONLY:-} ]]; then
 find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/closed.sha256"
 run ordinary npm run game:build
 if grep -rilE 'Alegreya|Nunito|field-hud.css' web/dist/assets web/dist/index.html; then exit 1; fi
 run unit npm run game:test
 export PLAYWRIGHT_SPEC='{home-field-controls,home-field-navigation,home-field-windows,home-field-movement}.spec.js'
 run browser npm run game:test:e2e
fi
