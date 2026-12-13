# #11 A1-fix → F
Only the coordinator updates the ledger and Git. Verify from mushroom-master with shasum -a 256 -c .agent/tasks/home-field-a1-fix/raw/reviewed.sha256. Keep the entire ignored raw directory alongside the proof locally. Do not publish private pilot data.

## Reproduce A1-fix
Use a fresh disposable local copy under /tmp/home-field.XXXXXXXX with no .env, same dependencies and nested core. Copy package*.json app web src tests vendor data docs bash wiki node_modules AGENTS.md .github .dockerignore .gitignore .gitmodules Dockerfile docker-compose.production.yml README.md. Copy only A1-fix scripts to the matching task path. Never run these output-producing commands on shared evidence.
```bash
set -eo pipefail
a=.agent/tasks/home-field-a1-fix
mkdir -p tmp "$a/raw"
export DATABASE_URL=''
bash "$a/run.sh"
node "$a/probe.mjs" 2>&1 | grep -v '^{' > "$a/raw/probe.log"
bash "$a/e2e.sh"
node "$a/dev.mjs" > "$a/raw/dev.log" 2>&1
shasum -a 256 -c "$a/raw/build.sha256"
```
Build before unit tests to exclude their generated gacha files. The dev smoke uses npm run game:start, local auth then /home?field=1. e2e.sh includes camera, recovery, lifecycle and playable via PLAYWRIGHT_SPEC. For return captures copy .agent/tasks/home-field-e1/raw/screenshots/{desktop,mobile}-return.{json,png} inside that disposable copy. Use separate fresh copies if running commands concurrently.

## Repeat F after commit
Follow home-field-f/handoff.md and recheck.sh in a separate checkout with the corrected full FIX_SHA and FIX_MANIFEST pointing to the above manifest, including its local proof. No test count change. The single Phaser visibility handler now emits .HIDDEN and .VISIBLE and sets isPaused. Assert exactly one on each active Home, zero after Classic. Recheck .BLUR/.FOCUS and the independent window properties. A1-fix probe injects one unrelated visibility listener, original F probe does not. Expect one start, one abandon, both bootstrap GETs (abandon sync and fresh Home), 14 unique field paths on each return. Preserve physical Telegram gates, rollback, full suite, motion review and #12. No release decision here.
