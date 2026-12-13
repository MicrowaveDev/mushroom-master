set -euo pipefail
f=.agent/tasks/home-field-h1
r=$f/raw
{
  printf '%s\n' "$f"/{spec.md,evidence.md,evidence.json,handoff.md,start.sh,scenes.mjs,check.mjs,stage.mjs,stage.html,stage.css,study.css,index.html,manifest.sh} "$r"/{.gitignore,input.log,g7.log,catalog.js,market.js}
  printf '%s\n' web/public/home-field/{terrain/edge_{left,right}_forest_01,props/{mushroom_cluster_small_amber,mycelium_lantern_amber}}.png web/public/artifacts/{rustbone_key,ash_library_urn,entropy_scepter_tip,sound_eater_velvet}.png
  find "$r/standalone" "$r/frames"  "$r/scenes" -type f \( -name '*.json' -o -name '*.png' \)
  printf '%s\n' web/public/{ui/mushroom-panel-trim.png,fonts/source-serif-4.woff2} web/src/{i18n,replay-portrait-config}.js app/server/game-data.js tests/game/{e2e-helpers,screenshot-capture}.js
  node --input-type=module -e 'import {mushrooms,STARTER_PRESETS} from "./app/server/game-data.js"; for(const m of mushrooms){console.log("web/public"+m.imagePath);for(const id of STARTER_PRESETS[m.id])console.log("web/public/artifacts/"+id+".png")}'
} | LC_ALL=C sort -u | xargs shasum -a 256 >"$r/reviewed.sha256"
shasum -a 256 -c "$r/reviewed.sha256" >/dev/null
shasum -a 256 "$r/reviewed.sha256"
