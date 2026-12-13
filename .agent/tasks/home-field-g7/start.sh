set -euo pipefail
f=.agent/tasks/home-field-g7
r=$f/raw
git rev-parse HEAD >$r/base
test "$(cat $r/base)" = cbf720c3a8ffaa083c19f2c3e056a79347bfc6f1
git diff --exit-code HEAD -- app web tests vendor
for i in f-recheck g{1..6} g5a; do
 d=.agent/tasks/home-field-$i
 node -e "const v=require('./$d/verdict.json');require('assert').equal(v.availableQA||v.verdict,'PASS');console.log('$i',v.availableQA||v.verdict,v.physicalTelegram||'',v.manifestSha256)" >>$r/input.log
 test "$(shasum -a 256 $d/raw/reviewed.sha256|cut -c1-64)" = "$(awk 'END{print $NF}' $r/input.log)"
 grep '  .agent/tasks/' "$d/raw/reviewed.sha256" >>$r/prior.sha256
done
shasum -a 256 -c $r/prior.sha256 >$r/before
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
echo "$w" >$r/root.log
mkdir -p "$w/$r" "$w/tmp"
cp -cR package*.json app web src tests vendor data docs bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/"
cp .agent/tasks/home-field-g5a/raw/product.sha256 "$w/$r/"
cd "$w"
test ! -e .env
shasum -a 256 -c "$r/product.sha256" >"$r/tested.log"
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/unit.sqlite"
npm run game:home-field:validate -- --production >$r/production.log 2>&1
npm run game:build >$r/build.log 2>&1
npm run game:build -- --mode closed-pilot >$r/closed.log 2>&1
npm run game:home-field:validate -- --production --closed-pilot >$r/validation.log 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >$r/build.sha256
find web/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >$r/ordinary.sha256
npm run game:test >$r/unit.log 2>&1
