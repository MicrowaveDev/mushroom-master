set -euo pipefail
f=.agent/tasks/home-field-g1
r="$PWD/$f/raw"
prev=.agent/tasks/home-field-f-recheck
node -e "const v=require('./$prev/verdict.json');require('assert').equal(v.availableQA,'PASS');console.log(v.availableQA,v.physicalTelegram)" >"$r/input.log"
shasum -a 256 -c "$prev/raw/reviewed.sha256" >"$r/before.log"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules "$w/"
cp "$f/smoke.mjs" "$w/$f/"
(
 cd "$w"
 test ! -e .env
 unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV
 export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/g1.sqlite"
 node "$f/smoke.mjs" >"$r/auth.log" 2>&1
 PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e >"$r/camera.log" 2>&1
)
shasum -a 256 -c "$prev/raw/reviewed.sha256" | cmp - "$r/before.log"
echo 'prior manifest unchanged' >>"$r/input.log"
