set -eo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE
export DATABASE_URL=''
e=.agent/tasks/home-field-e2b
f=.agent/tasks/home-field-f/raw
git rev-parse HEAD >$f/base
shasum -a 256 -c "$e/raw/reviewed.sha256" >$f/before
npm run game:home-field:validate -- --production >&$f/production.log
npm run game:build >&$f/build.log
npm run game:test >&$f/unit.log
npm run game:build -- --mode closed-pilot >&$f/closed.log
npm run game:home-field:validate -- --production --closed-pilot >&$f/validation.log
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | sort >$f/build.sha256
node "$e/pilot.mjs" 2>&1 | grep -v '^{' > "$f/pilot.log"
bash "$e/isolated.sh" --list > "$f/list.log"
bash "$e/isolated.sh" >& "$f/full.log"
shasum -a 256 -c "$e/raw/reviewed.sha256" >$f/after
