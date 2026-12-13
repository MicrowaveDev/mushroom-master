set -euo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE NODE_ENV
export DATABASE_URL=''
f=.agent/tasks/home-field-g7
r=$f/raw
cd "$(cat "$r/root.log")"
test -s "$r/build.sha256"
for job in "$@"; do
 case "$job" in
 long|depth) args=(probe.mjs --"$job");;
 *) args=("$job.mjs");;
 esac
 node "$f/${args[0]}" "${args[@]:1}" 2>&1 | grep --line-buffered -v '^{' >"$r/$job.log"
done
