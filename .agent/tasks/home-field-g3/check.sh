# From mushroom-master on macOS/APFS. Outputs stay under G3 only.
set -euo pipefail
f=.agent/tasks/home-field-g3
r="$PWD/$f/raw"
mkdir -p "$r"
node - <<'JS' >"$r/input.log"
const assert = require('node:assert/strict');
const first = require('./.agent/tasks/home-field-g1/verdict.json');
const f = require('./.agent/tasks/home-field-f-recheck/verdict.json');
assert.equal(first.verdict,'PASS');
assert.equal(require('./.agent/tasks/home-field-g2/verdict.json').verdict,'PASS');
console.log('G2 PASS');
assert.equal(f.availableQA,'PASS');
console.log('G1',first.verdict,'F availableQA',f.availableQA,'physicalTelegram', f.physicalTelegram);
JS
git rev-parse HEAD >>"$r/input.log"
for i in g1 f-recheck g2; do grep '  .agent/tasks/' .agent/tasks/home-field-$i/raw/reviewed.sha256 | shasum -a 256 -c >"$r/$i.log"; done
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp .agent/tasks/home-field-g3/smoke.mjs "$w/$f/"
(
 cd "$w"
 test ! -e .env
 unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
 export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
 npm run game:build >"$r/build.log" 2>&1
 node .agent/tasks/home-field-g3/smoke.mjs >"$r/auth.log" 2>&1
 PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e >"$r/camera.log" 2>&1
 cp -R "$f/raw/screenshots" "$r/"
 PLAYWRIGHT_SPEC=home-field-controls.spec.js npm run game:test:e2e >"$r/controls.log" 2>&1
 cp -R "$f/raw/controls" "$r/"
 npm run game:test >"$r/unit.log" 2>&1
 PLAYWRIGHT_SPEC='home-field-{effects,thalla,movement,lifecycle,playable,recovery}.spec.js' npm run game:test:e2e >"$r/field.log" 2>&1
 cp -R .agent/tasks/home-field-b/raw/ "$r/motion"
 for i in e1 e2a; do
   mkdir -p "$r/$i"
   cp -R ".agent/tasks/home-field-$i/raw/screenshots/" "$r/$i/"
 done
)
for i in g1 f-recheck g2; do grep '  .agent/tasks/' .agent/tasks/home-field-$i/raw/reviewed.sha256 | shasum -a 256 -c | cmp - "$r/$i.log"; done
echo 'prior hashes unchanged' >>"$r/input.log"
