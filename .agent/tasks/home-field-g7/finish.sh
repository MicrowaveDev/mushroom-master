set -euo pipefail
f=.agent/tasks/home-field-g7
r=$f/raw
w=$(cat "$r/root.log")
test -d "$w/full/test-results"
for p in "$f"/*.mjs; do cmp "$p" "$w/$p"; done
for job in build ordinary; do
 (cd "$w"; shasum -a 256 -c "$r/$job.sha256") >"$r/$job-check.log"
done
(cd "$w/baseline"; shasum -a 256 -c "$w/$r/f.sha256") | cmp - "$w/$r/f-check.log"
shasum -a 256 -c "$r/prior.sha256" >"$r/after"
shasum -a 256 -c "$r/grass.log" >"$r/grass-check.log"
# Keep only specific instrumented traces from the suite plus candidate and camera evidence.
rsync -a --exclude='tasks' "$w/$r/" "$r/"
dest="$r/screenshots/isolated"
for owner in e1 e2a; do
 sub="full/tasks/home-field-$owner/raw"
 mkdir -p "$dest/$sub"
 cp "$w/$r/screenshots/isolated/$sub"/{desktop,mobile}.json "$dest/$sub/"
done
cp -cR "$w/candidate/.agent/home-field-workspace/review" "$dest/candidate/"
cp -cR "$w/camera/.agent/tasks/home-field-g5/raw/screenshots" "$dest/camera/"
python3 "$f/check.py" | tee "$r/check.log"
