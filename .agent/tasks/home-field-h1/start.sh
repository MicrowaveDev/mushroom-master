set -euo pipefail
f=.agent/tasks/home-field-h1
r="$PWD/$f/raw"
test ! -e "$r/scenes"
g=.agent/tasks/home-field-g7
node -e 'const v=require("./.agent/tasks/home-field-g7/verdict.json");if(v.verdict!=="PASS")process.exit(1);console.log(v.verdict,v.manifestSha256)' >"$r/input.log"
git rev-parse HEAD >>"$r/input.log"
shasum -a 256 "$g/raw/reviewed.sha256" >>"$r/input.log"
shasum -a 256 -c "$g/raw/reviewed.sha256" >"$r/g7.log"
w=$(mktemp -d /tmp/home-field.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/$f" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules "$w/"
cp "$f/scenes.mjs" "$w/$f/"
(cd "$w"; node "$f/scenes.mjs") >>"$r/input.log"
cp -R "$w/tmp/scenes" "$r/"
