set -euo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE NODE_ENV
export DATABASE_URL=''
e=.agent/tasks/home-field-e2b
f=.agent/tasks/home-field-f-recheck
r=$f/raw
w=$(cat "$r/root.log")
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
cmp "$w/$r/build.sha256" .agent/tasks/home-field-a1-fix/raw/build.sha256
cp -R "$w/$r/" "$r/"
cd "$w"
node "$e/pilot.mjs" 2>&1 | grep -v '^{' > "$r/pilot.log"
bash "$e/isolated.sh" --list > "$r/list.log"
bash "$e/isolated.sh" >"$r/full.log" 2>&1
shasum -a 256 "$c"/web/public/home-field/terrain/*.png >$r/grass.log
HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT="$c" PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js bash "$e/isolated.sh" >"$r/candidate.log" 2>&1
PLAYWRIGHT_SPEC=home-field-camera.spec.js bash "$e/isolated.sh" >"$r/camera.log" 2>&1
bash "$f/archive.sh"
node "$f/dev.mjs" >"$r/dev.log" 2>&1
