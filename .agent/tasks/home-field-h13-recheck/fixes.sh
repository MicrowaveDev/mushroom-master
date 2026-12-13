set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(cat "$r/build.root")
test -d "$w/$f/raw" && test ! -e "$w/.env" && [[ $w = /tmp/h13r.???????? ]] || exit 1
for name in h12-fix h6-fix; do
 d=.agent/tasks/home-field-$name
 mkdir -p "$w/$d"
 sed 's|/home-field\.|/h13r.|' "$d/measure.mjs" >"$w/$d/measure.mjs"
 (cd "$w"; node "$d/measure.mjs" build) > "$r/$name.log" 2>&1 || { tail -20 "$r/$name.log";exit 1; }
 cp -cR "$w/$d/raw/frames" "$r/$name"
 echo PASS "$name"
done
