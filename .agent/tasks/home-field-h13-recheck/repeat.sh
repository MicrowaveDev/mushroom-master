set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(mktemp -d /tmp/h13r.XXXXXXXX)
trap 'rm -r "$w"' EXIT
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules "$w/"
cd "$w"
test ! -e .env
mkdir tmp
shasum -a 256 -c "$r/final.sha256" > "$r/repeat-input.log"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4371 PLAYWRIGHT_TEST_BACKEND_PORT=3371 PLAYWRIGHT_SPEC=home-field-tutorial.spec.js
status=0
npx playwright test --config=tests/game/playwright.config.js --grep 1440 --repeat-each=6 --retries=0 --workers=1 > "$r/repeat.log" 2>&1 || status=$?
mkdir "$r/repeat"
cp -cR test-results .agent/tasks "$r/repeat/"
exit "$status"
