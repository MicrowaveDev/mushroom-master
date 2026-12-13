set -euo pipefail
f=.agent/tasks/home-field-g7
r=$f/raw
w=$(cat "$r/root.log")
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
cd "$w"
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV SQLITE_STORAGE
export DATABASE_URL=''
out="$PWD/$r"
for job in full camera candidate; do
 (
 mkdir "$job"
 cp -cR package*.json app web src tests vendor data docs bash wiki node_modules "$job/"
 cd "$job"
 mkdir tmp
 case "$job" in
 full) npx playwright test --config=tests/game/playwright.config.js --list >"$out/list.log";;
 camera) export PLAYWRIGHT_SPEC=home-field-camera.spec.js;;
 candidate) export HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT="$c" PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js;;
 esac
 npm run game:test:e2e >"$out/$job.log" 2>&1
 port=$(awk '/frontend port/{print $NF;exit}' "$out/$job.log")
 find tmp/playwright-"$port"/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$out/$job.sha256"
 dest="$out/screenshots/isolated/$job"
 mkdir -p "$dest"
 cp -cR test-results "$dest/"
 if test -d .agent/tasks; then cp -cR .agent/tasks "$dest/"; fi
 )
done
