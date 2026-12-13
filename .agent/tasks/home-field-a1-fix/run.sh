set -euo pipefail
a=.agent/tasks/home-field-a1-fix
r=$a/raw
unset HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER NODE_ENV PLAYWRIGHT_SPEC
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/unit.sqlite"
npm run game:build >$r/build.log 2>&1
npm run game:build -- --mode closed-pilot >$r/closed.log 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | sort >$r/build.sha256
npm run game:test >$r/unit.log 2>&1
