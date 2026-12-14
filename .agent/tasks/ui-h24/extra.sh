set -eu
f=.agent/tasks/ui-h24
r="$f/raw"
test ! -e "$r/reviewed.sha256" && test ! -e "$r/extra.log" || exit 1
sed -e "s@from './@from '../ui-c6/@;s/4626/4864/g" .agent/tasks/ui-c6/extra.mjs > "$f/_extra.mjs"
export DATABASE_URL=''
status=0
node "$f/_extra.mjs" after "$r/extra" >"$r/extra.log" 2>&1 || status=$?
mv "$f/_extra.mjs" "$r/extra.mjs"
echo "$status"
exit "$status"
