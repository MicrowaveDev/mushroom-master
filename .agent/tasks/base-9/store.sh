set -eu
d=.agent/tasks/base-9
source .agent/tasks/base-8b/env.sh
mkdir -p "$d/raw/store"
sed -e "s|from './simulator.js'|from '../base-7/simulator.js'|" -e 's|base-8b/raw/store|base-9/raw/store|' -e "/await snap('restored');/r $d/cards.inc" .agent/tasks/base-7/shop.spec.js > "$d/shop.spec.js"
trap 'unlink "$d/shop.spec.js"' EXIT
npx playwright test --config="$d/store.config.js" > "$d/raw/store.log" 2>&1
