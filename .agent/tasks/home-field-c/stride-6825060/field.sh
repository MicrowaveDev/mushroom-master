set -eu
p=.agent/tasks/home-field-c/stride-6825060
t=tests/game/home-field-c-local.spec.js
test ! -e "$t"
cp "$p/field.js" "$t"
trap 'rm -f "$t"' EXIT
PLAYWRIGHT_SPEC=home-field-c-local.spec.js npm run game:test:e2e
