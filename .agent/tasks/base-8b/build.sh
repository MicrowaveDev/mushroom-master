#!/bin/bash
set -eu
source .agent/tasks/base-8b/env.sh
npm run game:build -- --outDir ../tmp/base8b-normal/dist
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production --closed-pilot
node .agent/tasks/base-8b/check.mjs
