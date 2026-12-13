set -euo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE NODE_ENV
export DATABASE_URL=''
f=.agent/tasks/home-field-f-recheck
r=$f/raw
cd "$(cat "$r/root.log")"
for s in probe network long; do
 node "$f/$s.mjs" 2>&1 | grep --line-buffered -v '^{' >"$r/$s.log"
done
shasum -a 256 -c "$r/build.sha256" >"$r/build-check.log"
