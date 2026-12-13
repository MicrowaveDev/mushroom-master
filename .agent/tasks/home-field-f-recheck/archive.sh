set -eo pipefail
r=.agent/tasks/home-field-f-recheck/raw
for job in full camera candidate; do
 root=$(head -1 "$r/$job.log" | cut -d' ' -f4)
 test -d "$root/test-results"
 dest="$r/screenshots/isolated/$job"
 mkdir -p "$dest"
 cp -R "$root/test-results" "$dest/"
 if test -d "$root/.agent/tasks"; then
   mkdir -p "$dest/tasks"; cp -R "$root"/.agent/tasks/home-field-* "$dest/tasks/"
 fi
 if test -d "$root/.agent/home-field-workspace/review"; then
   cp -R "$root/.agent/home-field-workspace/review" "$dest/"
 fi
 if test -d "$root/screenshots/home-field-preview"; then
   cp -R "$root/screenshots/home-field-preview" "$dest/"
 fi
 port=$(awk '/frontend port/{print $NF;exit}' "$r/$job.log")
 (
 cd "$root"
 find tmp/playwright-"$port"/dist -type f -exec shasum -a 256 {} + | sort
 ) >"$r/$job.sha256"
 for file in home-field/atlases/main.json home-field/characters/thalla/spritesheet.png; do
   cmp "tmp/closed-pilot/dist/$file" "$root/tmp/playwright-$port/dist/$file"
 done
done
