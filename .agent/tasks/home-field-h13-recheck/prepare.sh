# Only in a separate copy with a fresh raw/ directory and archived G7–H13 inputs.
set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
test "$(git rev-parse HEAD)" = 5156b0ccf85b1036bb212ee7d37280fb003a79cb
test "$(git -C vendor/backpack-game-core rev-parse HEAD)" = 7b832090a98b0f5f401b92b90a02312eef62e869
test ! -e "$r/build.root" && test ! -e "$r/reviewed.sha256" || exit 1
mkdir -p "$r"
(sw_vers; sysctl -n hw.model machdep.cpu.brand_string; node -v; git rev-parse HEAD; git -C vendor/backpack-game-core rev-parse HEAD; git submodule status vendor/backpack-game-core) > "$r/host.log"
python3 "$f/inputs.py" >"$r/before.log"
bash "$f/run.sh" build
w=$(cat "$r/build.root")
sed -e '/\/gacha-plan\//d' -e '/\.DS_Store/d' -e 's@  tmp/closed-pilot/dist/@  @' "$r/build.sha256" >"$r/http.sha256"
cmp "$r/http.sha256" "$f/pilot.sha256"
cp "$f"/{verify-local.mjs,pilot.sha256} "$w/$f/"
(cd "$w"; node "$f/verify-local.mjs") > "$r/served.log"
bash "$f/baseline.sh"
cp "$w/$f/raw/g7.sha256" "$r/"
