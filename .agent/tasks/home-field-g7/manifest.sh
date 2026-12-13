set -euo pipefail
f=.agent/tasks/home-field-g7
r=$f/raw
# Only G7 materials. Keep the large test output and local traces out of Git.
(
 find "$f" -maxdepth 1 -type f ! -name verdict.json
 find "$r" -maxdepth 1 -type f ! -name reviewed.sha256 ! -name root.log
 find "$r/screenshots" -type f ! -path '*/isolated/*'
 find "$r/screenshots/isolated/camera/screenshots" "$r/screenshots/isolated/candidate/review" -type f
 for job in full camera candidate; do
   echo "$r/screenshots/isolated/$job/test-results/.last-run.json"
 done
 for owner in e1 e2a; do
   echo "$r/screenshots/isolated/full/tasks/home-field-$owner/raw/desktop.json"
   echo "$r/screenshots/isolated/full/tasks/home-field-$owner/raw/mobile.json"
 done
) | LC_ALL=C sort | xargs shasum -a 256 >"$r/reviewed.sha256"
shasum -a 256 -c "$r/reviewed.sha256" >/dev/null
wc -l "$r/reviewed.sha256"
shasum -a 256 "$r/reviewed.sha256"
