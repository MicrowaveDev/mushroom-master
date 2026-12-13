# Collect only this clone's measurements and logs. Run after all browser checks.
set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(cat "$r/build.root")
test -d "$w/$f/raw" && test ! -e "$w/.env" && [[ $w = /tmp/h13r.???????? ]] || exit 1
cmp "$w/$f/raw/build.sha256" "$r/build.sha256"
(cd "$w"
 shasum -a 256 -c "$r/build.sha256" >"$r/build-check.log"
 shasum -a 256 -c "$r/ordinary.sha256" >"$r/ordinary-check.log"
 shasum -a 256 -c "$r/final.sha256" >"$r/clone-check.log"
)
for item in paired.json desktop.json mobile.json long-{desktop,mobile}.json depth-{desktop,mobile}.json disposal-{390,1440}.json screenshots gallery pending-home loading decode; do
 if [[ -e "$r/$item" ]]; then
   diff -qr "$w/$f/raw/$item" "$r/$item"
 else
   cp -cR "$w/$f/raw/$item" "$r/"
 fi
done
node "$f/gallery-check.mjs" >"$r/gallery.log"
python3 "$f/inputs.py" >"$r/after.log"
python3 "$f/scan.py" >"$r/scan.log"
python3 "$f/performance.py" >"$r/performance.log"
python3 "$f/proof.py" >"$r/check.log"
tail -1 "$r/check.log"
