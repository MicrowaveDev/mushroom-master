set -eu
f=.agent/tasks/ui-h24
r=$PWD/$f/raw
base=$PWD
test ! -f .env && test ! -e "$r/reviewed.sha256" || exit 1
test "$(git rev-parse HEAD)" = 641410c97dd9fd7c46e6ecfec35ef43e86bb5cd8
test "$(git -C vendor/backpack-game-core rev-parse HEAD)" = ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/h24-unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4764 PLAYWRIGHT_TEST_BACKEND_PORT=4664 FRAME_PORT=4864
run(){
 local name=$1 rc=0
 shift
 test ! -f "$r/$name.log" || exit 1
 echo "$(date) $name $*" >>"$r/jobs.txt"
 "$@" >"$r/$name.log" 2>&1 || rc=$?
 echo "$(date) $name $rc" | tee -a "$r/jobs.txt"
 df -h . | tail -1 >> "$r/jobs.txt"
}
case $1 in
 test) run test npm test; run game:test npm run game:test ;;
 repeat*) run "$1" npm test ;;
 core) run core npm --prefix vendor/backpack-game-core test ;;
 builds)
 for a in home-field:validate artifacts:validate season:validate artifacts:provenance:check season:provenance:check;do run "${a//:/-}" npm run "game:$a";done
 run connectors npm run game:home-field:validate -- --check-connectors --check-edge-profiles
 run ordinary npm run game:build
 run pilot npm run game:build -- --mode closed-pilot
 ln -s closed-pilot tmp/catalog-pilot
 run isolation node .agent/tasks/field-catalog/check-build.mjs
 unlink tmp/catalog-pilot
 for a in A B C;do cmp web/src/home-field/woodland/frames/$a.png tmp/closed-pilot/dist/assets/$a-*.png;done
 find web/dist tmp/closed-pilot/dist -type f -print0 | xargs -0 shasum -a 256 >"$r/bundles.sha256" ;;
 full|camera|candidate|playground|screens)
 w="$r/stage"
 if [ "$1" = full ];then
 mkdir -p "$w/web" "$w/tmp"
 cp -cR app tests package*.json "$w/"
 cp -cR web/{src,index.html,*.js} "$w/web/"
 ln -s "$base/web/public" "$w/web/public"
 for d in vendor src node_modules data docs wiki bash;do ln -s "$base/$d" "$w/$d";done
 find app tests web/src -type f -print0 | xargs -0 shasum -a 256 > "$r/source.sha256"
 fi
 cd "$w"
 shasum -a 256 -c "$r/source.sha256" >"$r/$1-input.log"
 export SQLITE_STORAGE="$w/tmp/unit.sqlite"
 case $1 in
 camera) export PLAYWRIGHT_SPEC=home-field-camera.spec.js ;;
 candidate) export PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT=/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/candidates/grass-family/latest
 shasum -a 256 "$HOME_FIELD_CANDIDATE_ROOT"/web/public/home-field/terrain/*.png >"$r/grass.sha256" ;;
 playground) export PLAYWRIGHT_SPEC='{home-field-audit,home-field-book,home-field-community,home-field-controls,home-field-effects,home-field-entry,home-field-first,home-field-lifecycle,home-field-movement,home-field-playable,home-field-rewards,home-field-thalla,home-field-tutorial,home-field-windows,home-field-workshop,home-field-recovery,home-field-preview}.spec.js' ;;
 screens) export PLAYWRIGHT_SPEC='{screenshots,home-field-preview}.spec.js' ;;
 esac
 run "$1-list" npx playwright test --config=tests/game/playwright.config.js --list
 if [ "$1" = screens ];then
   unset PLAYWRIGHT_SPEC
   run screens npm run game:test:screens
 else
   run "$1" npm run game:test:e2e
 fi
 if [ "$1" = full ];then
  mkdir -p "$r/captures"
  for folder in tmp/*-frames tmp/h18-e2e; do if [ -d "$folder" ];then mv "$folder" "$r/captures/";fi;done
 fi
 for d in .agent test-results;do if [ -d "$d" ];then mv "$d" "$r/$1-$d";fi;done ;;
esac
