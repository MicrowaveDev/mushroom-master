# macOS APFS, run with env -i PATH="$PATH" HOME="$HOME" bash .../check.sh before|after
set -euo pipefail
f=.agent/tasks/home-field-h15
r=$PWD/$f/raw
job=${1:?before or after}
[[ $job = before || $job = after ]]
test ! -e "$r/reviewed.sha256"
w=$(mktemp -d /tmp/h15.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cp "$f"/*.mjs "$w/$f/"
if [[ $job = before ]]; then
  git archive 147f1295c6d71c37601e13787118fe4c65cb9f05 web/src/home-field/FieldBook.js web/src/home-field/book.css web/src/home-field/woodland-type.css web/src/main.js web/home-field-pilot.js web/vite.config.js | tar -xf - -C "$w"
fi
cd "$w"
test ! -e .env
shasum -a 256 -c "$r/fonts.sha256"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4478 PLAYWRIGHT_TEST_BACKEND_PORT=3478
run() {
 local log="$r/$1.log"
 shift
 "$@" >"$log" 2>&1 || { tail -45 "$log"; exit 1; }
 echo PASS "$log"
}
if [[ $job = after ]]; then run dev node "$f/dev.mjs" "$r/dev"; fi
run "$job-pilot" npm run game:build -- --mode closed-pilot
if [[ $job = after ]]; then
 run build npm run game:build
 if grep -rilE 'Alegreya|Nunito|woodland-type' web/dist/assets web/dist/index.html; then exit 1; fi
 find web/dist/assets web/dist/fonts -type f -exec shasum -a 256 {} + | sort >"$r/ordinary.sha256"
 find web/dist -iname "*.woff2" >"$r/ordinary-fonts.log"
 test "$(cat "$r/ordinary-fonts.log")" = web/dist/fonts/source-serif-4.woff2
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
if [[ $job = after ]]; then
 run unit npm run game:test
 export PLAYWRIGHT_SPEC='home-field-{book,navigation,windows}.spec.js'
 run browser npm run game:test:e2e
 mkdir -p "$r/frames"
 cp -R .agent/tasks/home-field-h7/raw/frames/ "$r/frames/"
fi
