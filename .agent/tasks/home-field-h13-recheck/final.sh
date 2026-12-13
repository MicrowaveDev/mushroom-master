set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(mktemp -d /tmp/h13r.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cd "$w"
test ! -e .env
mkdir tmp
shasum -a 256 tests/game/*.spec.js >"$r/final.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4367 PLAYWRIGHT_TEST_BACKEND_PORT=3367
npx playwright test --config=tests/game/playwright.config.js --list >"$r/final-list.log"
status=0
npm run game:test:e2e >"$r/final.log" 2>&1 || status=$?
mkdir "$r/final"
cp -cR test-results .agent/tasks "$r/final/"
shasum -a 256 -c "$r/final.sha256" >"$r/final-check.log"
exit "$status"
