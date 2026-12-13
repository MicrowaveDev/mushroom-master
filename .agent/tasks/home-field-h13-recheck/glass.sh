set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(cat "$r/build.root")
a=.agent/tasks/home-field-h3a
python3 "$a/contrast.py" >"$r/contrast.log"
sed 's|/home-field\.|/h13r.|' "$a/study.mjs" >"$w/$f/study.mjs"
cd "$w"
node "$f/study.mjs" after >"$r/glass.log" 2>&1
cp -cR tmp/modes "$r/glass"
