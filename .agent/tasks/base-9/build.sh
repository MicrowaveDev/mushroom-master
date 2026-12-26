set -eu
d=.agent/tasks/base-9
source "$d/env.sh"
npm run game:build -- --outDir ../tmp/base9-normal/dist
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production --closed-pilot
sed 's/base8b-normal/base9-normal/' .agent/tasks/base-8b/check.mjs > "$d/check.mjs"
trap 'unlink "$d/check.mjs"' EXIT
node "$d/check.mjs"
