#!/bin/bash
set -eu
d=.agent/tasks/base-12
export MUSHROOM_MASTER_ASSET_OFFLINE=true
npm run game:build -- --outDir ../tmp/base12-normal/dist
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production --closed-pilot
sed -e 's/base8b-normal/base12-normal/' -e 's/verifiedArt(true, true)/verifiedArt(true, true, true)/' \
    -e 's/size !== 10/size !== 11/' -e 's/three props/four props/' \
    -e 's/oyster_bench/oyster_bench|velvet_spore_mat|estateMoss|test_fence_/' .agent/tasks/base-8b/check.mjs > "$d/check.mjs"
trap 'unlink "$d/check.mjs"' EXIT
node "$d/check.mjs"
