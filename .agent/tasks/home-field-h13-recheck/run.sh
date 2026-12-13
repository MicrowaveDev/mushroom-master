set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r="$PWD/$f/raw"
job=$1
w=$(mktemp -d /tmp/h13r.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
echo "$w" >"$r/$job.root"
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
mkdir -p "$w/$f/raw" "$w/tmp"
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md "$w/"
cd "$w"
test ! -e .env
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite"
case $job in
build)
npm run game:home-field:validate -- --production >"$r/production.log" 2>&1
npm run game:build >"$r/build.log" 2>&1
npm run game:build -- --mode closed-pilot >"$r/closed.log" 2>&1
npm run game:home-field:validate -- --production --closed-pilot >"$r/validation.log" 2>&1
find tmp/closed-pilot/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/build.sha256"
find web/dist -type f -exec shasum -a 256 {} + | LC_ALL=C sort >"$r/ordinary.sha256"
cp "$r/build.sha256" "$f/raw/"
trap - EXIT;;
unit)
(cd vendor/backpack-game-core && npm test) >"$r/core.log" 2>&1
npm run game:test >"$r/unit.log" 2>&1
npm test >"$r/all-unit.log" 2>&1;;
esac
