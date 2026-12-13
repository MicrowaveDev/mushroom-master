set -eu
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV SQLITE_STORAGE
export DATABASE_URL=''
PLAYWRIGHT_SPEC='home-field-{lifecycle,playable,camera,recovery}.spec.js' npm run game:test:e2e >.agent/tasks/home-field-a1-fix/raw/e2e.log 2>&1
