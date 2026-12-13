set -euo pipefail
f=.agent/tasks/home-field-h13
r=$PWD/$f/raw
w=$(mktemp -d /tmp/h13.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cd "$w"
test ! -e .env
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
shasum -a 256 -c "$r/final.sha256" >"$r/recheck-input.log"
npm run game:home-field:validate -- --production >"$r/final-production.log" 2>&1
npm run game:build >"$r/final-build.log" 2>&1
npm run game:build -- --mode closed-pilot >"$r/final-closed.log" 2>&1
npm run game:home-field:validate -- --production --closed-pilot >"$r/final-validation.log" 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort | cmp - "$r/build.sha256"
find web/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort | cmp - "$r/ordinary.sha256"
echo 'Distributions identical' >>"$r/recheck-input.log"
(cd vendor/backpack-game-core && npm test) >"$r/final-core.log" 2>&1
npm run game:test >"$r/final-unit.log" 2>&1
npm test >"$r/final-all-unit.log" 2>&1
