# From mushroom-master on macOS/APFS. Outputs stay under G6 only.
set -euo pipefail
f=.agent/tasks/home-field-g6
r="$PWD/$f/raw"
mkdir -p "$r"
node - <<'JS' >"$r/input.log"
const assert = require('node:assert/strict');
const first = require('./.agent/tasks/home-field-g1/verdict.json');
const f = require('./.agent/tasks/home-field-f-recheck/verdict.json');
assert.equal(first.verdict,'PASS');
assert.equal(require('./.agent/tasks/home-field-g2/verdict.json').verdict,'PASS');
assert.equal(require('./.agent/tasks/home-field-g3/verdict.json').verdict,'PASS');
assert.equal(require('./.agent/tasks/home-field-g4/verdict.json').verdict,'PASS'); console.log('G2 G3 G4 PASS');
assert.equal(require('./.agent/tasks/home-field-g5/verdict.json').verdict,'PASS'); console.log('G5 PASS');
assert.equal(f.availableQA,'PASS');
console.log('G1',first.verdict,'F availableQA',f.availableQA,'physicalTelegram', f.physicalTelegram);
JS
git rev-parse HEAD >>"$r/input.log"
for i in g1 f-recheck g2 g3 g4 g5; do grep '  .agent/tasks/' .agent/tasks/home-field-$i/raw/reviewed.sha256 | shasum -a 256 -c >"$r/$i.log"; done
shasum -a 256 docs/{game-requirements,user-flows}.md tests/game/home-field-audit.spec.js >"$r/product.sha256"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp .agent/tasks/home-field-g6/smoke.mjs "$w/$f/"
(
 cd "$w"
 test ! -e .env
 unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
 export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
 shasum -a 256 -c "$r/product.sha256" >"$r/tested.log"
 PLAYWRIGHT_SPEC=home-field-audit.spec.js npm run game:test:e2e >"$r/audit.log" 2>&1 || { tail -80 "$r/audit.log"; exit 1; }
 cp -R "$f/raw/audit" "$r/"
 npm run game:home-field:validate -- --check-connectors --check-edge-profiles >"$r/validate.log" 2>&1
 npm run game:build >"$r/build.log" 2>&1
 node .agent/tasks/home-field-g6/smoke.mjs >"$r/auth.log" 2>&1
 PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e >"$r/camera.log" 2>&1
 cp -R .agent/tasks/home-field-g5/raw/screenshots "$r/"
 PLAYWRIGHT_SPEC='home-field-{controls,first,effects,thalla,movement,lifecycle,playable,recovery}.spec.js' npm run game:test:e2e >"$r/field.log" 2>&1
 cp -R .agent/tasks/home-field-g3/raw/controls "$r/"
 cp -R .agent/tasks/home-field-e2a/raw/screenshots "$r/motion"
 cp -R .agent/tasks/home-field-g4/raw/first "$r/"
 npm run game:test >"$r/unit.log" 2>&1


)
for i in g1 f-recheck g2 g3 g4 g5; do grep '  .agent/tasks/' .agent/tasks/home-field-$i/raw/reviewed.sha256 | shasum -a 256 -c | cmp - "$r/$i.log"; done
echo 'prior hashes unchanged' >>"$r/input.log"
node "$f/sidecars.mjs" >"$r/sidecars.log"
