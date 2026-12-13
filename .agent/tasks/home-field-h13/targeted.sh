set -euo pipefail
f=.agent/tasks/home-field-h13
r=$PWD/$f/raw
w=$(mktemp -d /tmp/h13.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules "$w/"
cd "$w"
test ! -e .env
mkdir tmp
python3 "$r/../diagnostic.py"
python3 "$r/../recovery.py"
cp tests/game/home-field-{audit,recovery}.spec.js "$r/"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4366 PLAYWRIGHT_TEST_BACKEND_PORT=3366
export PLAYWRIGHT_SPEC='{home-field-audit,home-field-recovery,home-field-community}.spec.js'
status=0
npm run game:test:e2e >"$r/targeted.log" 2>&1 || status=$?
mkdir "$r/targeted"
cp -cR test-results .agent/tasks "$r/targeted/"
exit "$status"
