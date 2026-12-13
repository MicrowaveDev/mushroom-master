#!/bin/bash
set -euo pipefail
# Run from mushroom-master. No links to proof, outputs, DB or environment files.
root=$(mktemp -d "${TMPDIR:-/tmp}/home-field.XXXXXXXX")
echo "Isolated suite root $root"
rsync -a --exclude=.git --exclude=.env --exclude=node_modules --exclude=dist --exclude=.agent \
  package*.json app web src tests vendor data docs bash wiki "$root/"
ln -s "$PWD/node_modules" "$root/node_modules"
cd "$root"
mkdir -p tmp
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER
unset NODE_ENV
export DATABASE_URL=''
if [[ ${1:-} == --list ]]; then
  exec npx playwright test --config=tests/game/playwright.config.js --list
fi
npm run game:test:e2e
