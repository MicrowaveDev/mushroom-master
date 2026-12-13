set -euo pipefail
f=.agent/tasks/home-field-f-recheck
r=$f/raw
a=.agent/tasks/home-field-a1-fix
w=$(cat "$r/root.log")
test -f "$w/$r/build-check.log"
rsync -a "$w/$r/" "$r/"
python3 "$a/inputs.py" >$r/after
shasum -a 256 -c "$a/raw/reviewed.sha256" >$r/fix-after
(cd "$w"; shasum -a 256 -c "$r/build.sha256" >/dev/null)
for s in heap.mjs long.mjs probe.mjs dev.mjs network.mjs archive.sh; do cmp "$f/$s" "$w/$f/$s"; done
python3 "$f/check.py" | tee "$r/check.log"
