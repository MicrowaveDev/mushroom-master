set -euo pipefail
f=.agent/tasks/home-field-g7
r=$f/raw
w=$(cat "$r/root.log")
base=0e88141b815beefce1a7a9a1a5c261d2622f9d57
git diff --exit-code "$base" HEAD -- app vendor package*.json web/public web/vite.config.js web/home-field-pilot.js
git diff --stat "$base" HEAD -- web/src >"$r/source.log"
b="$w/baseline"
mkdir -p "$b/web"
cp -cR package*.json app vendor docs node_modules "$b/"
cp -cR web/public web/*.js web/index.html "$b/web/"
git archive "$base" web/src | tar -xf - -C "$b"
cp .agent/tasks/home-field-f-recheck/raw/build.sha256 "$w/$r/f.sha256"
cd "$b"
export DATABASE_URL='' SQLITE_STORAGE="$PWD/local.sqlite"
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV
npm run game:build -- --mode closed-pilot >"$w/$r/f-build.log" 2>&1
shasum -a 256 -c "$w/$r/f.sha256" >"$w/$r/f-check.log"
