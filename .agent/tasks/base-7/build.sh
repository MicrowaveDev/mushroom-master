#!/bin/bash
set -eu
d=.agent/tasks/base-7
source "$d/env.sh"
npm run game:build -- --outDir ../tmp/base6-normal/dist
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production --closed-pilot
node "$d/check.mjs"
