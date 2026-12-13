set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r="$PWD/$f/raw"
job=optins
w=$(mktemp -d /tmp/h13r.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
echo "$w" >"$r/$job.root"
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
mkdir -p "$w/$f/raw" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cd "$w"
test ! -e .env
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
shasum -a 256 -c "$r/final.sha256" >"$r/optins-input.log"
shasum -a 256 "$c"/web/public/home-field/terrain/*.png >"$r/grass.log"
PLAYWRIGHT_SPEC=home-field-camera.spec.js PLAYWRIGHT_TEST_FRONTEND_PORT=4368 PLAYWRIGHT_TEST_BACKEND_PORT=3368 npm run game:test:e2e >"$r/final-camera.log" 2>&1
mkdir "$r/optins"
cp -cR .agent/tasks "$r/optins/"
HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT="$c" PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js PLAYWRIGHT_TEST_FRONTEND_PORT=4369 PLAYWRIGHT_TEST_BACKEND_PORT=3369 npm run game:test:e2e >"$r/final-candidate.log" 2>&1
cp -cR .agent/home-field-workspace/review "$r/optins/"
