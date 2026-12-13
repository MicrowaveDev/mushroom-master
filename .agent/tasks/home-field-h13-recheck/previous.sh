set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(cat "$r/build.root")
b="$w/previous"
base=7dc2da3025a557d92f4f30879dfbcae44f1af7f4
core=vendor/backpack-game-core
mkdir -p "$b/$core"
git diff --exit-code "$base" HEAD -- web/public
cp -cR web/public "$b/public"
cp -cR node_modules "$b/"
git archive "$base" package.json app web docs | tar -xf - -C "$b"
cp -cR "$b/public/" "$b/web/public/"
git -C "$core" archive "$(git rev-parse "$base:$core")" | tar -xf - -C "$b/$core"
cp .agent/tasks/home-field-h13/raw/build.sha256 "$w/$f/raw/previous.sha256"
cd "$b"
export DATABASE_URL='' SQLITE_STORAGE="$b/local.sqlite"
npm run game:build -- --mode closed-pilot >"$r/previous-build.log" 2>&1
shasum -a 256 -c "$w/$f/raw/previous.sha256" >"$r/previous-check.log"
cd "$w"
cp "$r/../transition.mjs" "$f/"
for version in previous current; do
 node "$f/transition.mjs" "$version" > "$r/transition-$version.log" 2>&1
done
