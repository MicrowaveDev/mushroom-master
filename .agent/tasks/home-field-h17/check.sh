# macOS APFS, run with env -i PATH="$PATH" HOME="$HOME" bash .../check.sh before|after|tutorial|refine|gallery
set -euo pipefail
f=.agent/tasks/home-field-h17
r=$PWD/$f/raw
job=${1:?before, after or tutorial}
refine=0
if [[ $job = gallery ]]; then refine=2; job=after; fi
if [[ $job = refine ]]; then refine=1; job=after; fi
[[ $job = before || $job = after || $job = tutorial ]]
test ! -e "$r/reviewed.sha256"
if [[ -n ${DRAFT:-} ]]; then
  r="$r/$DRAFT"
  mkdir -p "$r"
  cp "$f/raw/fonts.sha256" "$r/"
fi
w=$(mktemp -d /tmp/h17.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/"
if [[ $job = before ]]; then
  rm -rf "$w/web/src/home-field/recap"
  git archive c66540e8b164ec1e06a1e00274cf97364d6ff352 web/src web/home-field-pilot.js | tar -xf - -C "$w"
fi
for i in 15 16; do
 sed "s/h$i\./h17./g;s@/tmp/read.sqlite@/tmp/read$i.sqlite@g" ".agent/tasks/home-field-h$i/read.mjs" >"$w/$f/h$i.mjs"
done
cd "$w"
test ! -e .env
shasum -a 256 -c "$r/fonts.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4488 PLAYWRIGHT_TEST_BACKEND_PORT=3488
run() {
 local log="$r/$1.log"
 shift
 "$@" >"$log" 2>&1 || { tail -45 "$log"; exit 1; }
 echo PASS "$log"
}
if [[ $job = tutorial ]]; then
 export PLAYWRIGHT_SPEC=home-field-tutorial.spec.js
 run repeat npm run game:test:e2e
 cp -R .agent/tasks/home-field-h6-fix/raw/frames/ "$r/repeat/"
 exit 0
fi
if [[ $refine = 0 && $job = after && -z ${DRAFT:-} ]]; then run dev node "$f/dev.mjs" "$r/dev"; fi
run "$job-pilot" npm run game:build -- --mode closed-pilot
if [[ $job = after ]]; then
 run build npm run game:build
 if grep -rilE 'Alegreya|Nunito|woodland-type|thalla-(cleared|eliminated)-' web/dist/assets web/dist/index.html; then exit 1; fi
 find web/dist/assets web/dist/fonts -type f -exec shasum -a 256 {} + | sort >"$r/ordinary.sha256"
 find web/dist -iname "*.woff2" >"$r/ordinary-fonts.log"
 test "$(cat "$r/ordinary-fonts.log")" = web/dist/fonts/source-serif-4.woff2
 for asset in web/src/home-field/recap/*.png; do
   name=${asset##*/}
   cmp "$asset" tmp/closed-pilot/dist/assets/"${name%.png}"-*.png
 done
 for font in web/src/home-field/fonts/*.woff2; do
   name=${font##*/}
   cmp "$font" tmp/closed-pilot/dist/assets/"${name%.woff2}"-*.woff2
 done
 for font in web/src/home-field/fonts/*.txt; do
   cmp "$font" "tmp/closed-pilot/dist/fonts/${font##*/}"
 done
fi
find tmp/closed-pilot/dist/assets tmp/closed-pilot/dist/fonts -type f -exec shasum -a 256 {} + 2>/dev/null | sort >"$r/$job.sha256" || test "$job" = before
run "$job" node "$f/read.mjs" "$job" "$r/$job"
if [[ $job = after && -z ${DRAFT:-} ]]; then
 find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/closed.sha256"
 for i in 15 16; do run "h$i" node "$f/h$i.mjs" after "$r/h$i"; done
 shasum -a 256 -c "$r/closed.sha256" >"$r/dist-check.log"
 if [[ $refine = 2 ]]; then exit 0; fi
 run unit npm run game:test
 export PLAYWRIGHT_SPEC='{home-field-rewards,home-field-journal,home-field-tutorial,home-field-community,home-field-book}.spec.js'
 if [[ $refine = 1 ]]; then
   export PLAYWRIGHT_SPEC=home-field-rewards.spec.js
   run rewards npm run game:test:e2e
 else
   run browser npm run game:test:e2e
 fi
 mkdir -p "$r/frames"
 cp -R .agent/tasks/home-field-h11/raw/frames/ "$r/frames/"
 if [[ $refine = 0 ]]; then cp -R .agent/tasks/home-field-h6-fix/raw/frames/ "$r/tutorial/"; fi
fi
