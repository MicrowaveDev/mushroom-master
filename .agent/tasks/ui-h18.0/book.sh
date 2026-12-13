set -eu
f=.agent/tasks/ui-h18.0
test ! -e "$f/raw/reviewed.sha256"
export DATABASE_URL='' PLAYWRIGHT_TEST_FRONTEND_PORT=4718 PLAYWRIGHT_TEST_BACKEND_PORT=4618 PLAYWRIGHT_SPEC=home-field-book.spec.js
npm run game:test:e2e > "$f/raw/$1.log" 2>&1
