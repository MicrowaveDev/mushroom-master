set -u
r=.agent/tasks/ui-h24/raw
hub=/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent
export ARTIFACT_IMAGE_WORKSPACE="$hub/artifact-image-workspace" SEASON_IMAGE_WORKSPACE="$hub/season-image-workspace"
for task in 'home-field:validate -- --production --closed-pilot' 'home-field:validate -- --production' 'artifacts:validate -- --all' 'season:validate -- --all';do
  log="$r/${task// /_}.log"
  npm run game:$task >"$log" 2>&1
  echo "$task $?" >> "$r/art.txt"
done
