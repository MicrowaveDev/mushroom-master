set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(cat "$r/build.root")
b="$w/baseline"
base=cbf720c3a8ffaa083c19f2c3e056a79347bfc6f1
core=vendor/backpack-game-core
mkdir -p "$b/$core"
git diff --exit-code "$base" HEAD -- web/public
cp -cR web/public "$b/public"
cp -cR node_modules "$b/"
git archive "$base" package.json app web docs | tar -xf - -C "$b"
cp -cR "$b/public/" "$b/web/public/"
git -C "$core" archive "$(git rev-parse "$base:$core")" | tar -xf - -C "$b/$core"
cp .agent/tasks/home-field-g7/raw/build.sha256 "$w/$f/raw/g7.sha256"
cd "$b"
export DATABASE_URL='' SQLITE_STORAGE="$b/local.sqlite"
npm run game:build -- --mode closed-pilot >"$r/g7-build.log" 2>&1
shasum -a 256 -c "$w/$f/raw/g7.sha256" >"$r/g7-check.log"
