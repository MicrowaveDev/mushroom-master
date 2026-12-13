set -euo pipefail
f=.agent/tasks/home-field-f-recheck
r=$f/raw
a=.agent/tasks/home-field-a1-fix
e=.agent/tasks/home-field-e2b
git rev-parse HEAD >$r/base
test "$(cat $r/base)" = 0e88141b815beefce1a7a9a1a5c261d2622f9d57
git diff --exit-code HEAD -- app web tests vendor
python3 $a/inputs.py >$r/before
shasum -a 256 -c $a/raw/reviewed.sha256 >$r/fix-before
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
echo "$w" >$r/root.log
mkdir -p "$w/$f/raw" "$w/$e" "$w/tmp"
cp -R package*.json app web src tests vendor data docs bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$e"/{isolated.sh,pilot.mjs} "$w/$e/"
rsync -a --exclude=raw "$f/" "$w/$f/"
cd "$w"
test ! -e .env
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/unit.sqlite"
npm run game:home-field:validate -- --production >$r/production.log 2>&1
npm run game:build >$r/build.log 2>&1
npm run game:build -- --mode closed-pilot >$r/closed.log 2>&1
npm run game:home-field:validate -- --production --closed-pilot >$r/validation.log 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | sort >$r/build.sha256
npm run game:test >$r/unit.log 2>&1
