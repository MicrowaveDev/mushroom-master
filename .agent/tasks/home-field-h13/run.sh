set -euo pipefail
f=.agent/tasks/home-field-h13
r="$PWD/$f/raw"
job=$1
w=$(mktemp -d /tmp/h13.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
echo "$w" >"$r/$job.root"
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
mkdir -p "$w/$f/raw" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cd "$w"
test ! -e .env
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
case $job in
full|camera|candidate|diagnostic|repeat)
case $job in
full) port=4361; npx playwright test --config=tests/game/playwright.config.js --list >"$r/list.log";;
repeat) port=4365
if ! cmp -s tests/game/home-field-audit.spec.js "$r/diagnostic.spec.js"; then python3 "$r/../diagnostic.py"; fi
cmp tests/game/home-field-audit.spec.js "$r/diagnostic.spec.js"
shasum -a 256 tests/game/*.spec.js >"$r/repeat.sha256";;
diagnostic) port=4364
export PLAYWRIGHT_SPEC=home-field-audit.spec.js
python3 "$r/../diagnostic.py"
cp tests/game/home-field-audit.spec.js "$r/diagnostic.spec.js"
;;
camera) port=4362; export PLAYWRIGHT_SPEC=home-field-camera.spec.js;;
candidate) port=4363; export HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT="$c" PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js;;
esac
export PLAYWRIGHT_TEST_FRONTEND_PORT=$port PLAYWRIGHT_TEST_BACKEND_PORT=$((port-1000))
status=0
npm run game:test:e2e >"$r/$job.log" 2>&1 || status=$?
mkdir "$r/$job"
cp -cR test-results "$r/$job/"
if test -d .agent/tasks; then cp -cR .agent/tasks "$r/$job/"; fi
exit "$status";;
build)
npm run game:home-field:validate -- --production >"$r/production.log" 2>&1
npm run game:build >"$r/build.log" 2>&1
npm run game:build -- --mode closed-pilot >"$r/closed.log" 2>&1
npm run game:home-field:validate -- --production --closed-pilot >"$r/validation.log" 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/build.sha256"
find web/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/ordinary.sha256"
cp "$r/build.sha256" "$f/raw/"
trap - EXIT;;
unit)
(cd vendor/backpack-game-core && npm test) >"$r/core.log" 2>&1
npm run game:test >"$r/unit.log" 2>&1
npm test >"$r/all-unit.log" 2>&1;;
esac
