# E2b · #11 · 421a2225f670b475e394793ba9fa0b201a9283ce + raw/reviewed.sha256

AC1 PASS · E2a PASS, verified 159 base and evidence hashes. C remains blocked on AC6 with #12 deferred. Unchanged disabled defaults. No scene chunk, pilot atlas, stage or pilot sheet in ordinary dist. Its legacy public preview sheet 404cb25e is unchanged.

raw/check.log, raw/exclusion.log, raw/ordinary.log, raw/build.log, raw/validate.log, raw/ordinary-validation.log, raw/pilot.log

AC2 PASS · Loopback isolated SQLite, actual dist and bootstrap. Empty, Thalla, Lomie, disabled query, forced on fresh bootstrap, unsupported renderer, ordinary build despite enabled flag. Forced beats disabled in browser spec. Dev smoke verifies exact draft, keyboard and teardown.

raw/pilot.log, raw/dev.log, raw/recovery.log

AC3 PASS · Empty account on /home reaches picker with no hero download or run. Walking then choosing another hero removes reopen. Reload stays classic until selecting Thalla. Existing query workflows pass.

raw/pilot.log, raw/recovery.log, raw/regression.log

AC4 PASS · Schema mismatch, missing and malformed atlas, gate, base grass, missing and corrupt sheet recover with one schema or atlas warning. Both viewport tests exercise real classic start then resume after missing Journey.

raw/recovery.log

AC5 PASS · Canvas works without WebGL. No 2D context prevents Phaser evaluation and logs webgl. Forced WebGL-off lifecycle cycles pass.

raw/recovery.log, raw/regression.log

AC6 PASS · Unavailable module uses atlas. Mount deadline includes import and images. Late module executes after fallback without a game on the detached host. Delayed image after a 1.3s import delay leaves no canvas or running loop. 5000.6 and 5001.1 ms measured at warning, subject to browser scheduling.

raw/recovery.log

AC7 PASS · Missing repeated leaf_sprout_01 logged once with ID and path. Canvas ready and keyboard Journey usable.

raw/recovery.log

AC8 PASS · Bootstrap version plus build digest on 14 requests including JSON and nested sheet. One byte in grass or sheet changes version with stable names. Runtime checks exact atlas hash.

raw/pilot.log, raw/recovery.log, raw/unit.log

AC9 PASS · 673 unit, 19 recovery, 43 isolated regression, both builds and validations. All four primary PNG sidecars and eight motion regression sidecars clear. Gates, hero, HUD and classic start visible. No horizontal overflow. Isolated discovery 118 tests across 20 files. F owns full suite and devices.

raw/unit.log, raw/recovery.log, raw/regression.log, raw/list.log, raw/build.log, raw/ordinary.log, raw/validate.log, raw/ordinary-validation.log, raw/screenshots/desktop-classic.json, raw/screenshots/desktop-classic.png, raw/screenshots/desktop-field.json, raw/screenshots/desktop-field.png, raw/screenshots/mobile-classic.json, raw/screenshots/mobile-classic.png, raw/screenshots/mobile-field.json, raw/screenshots/mobile-field.png, raw/screenshots/regression/desktop-arrival.json, raw/screenshots/regression/desktop-arrival.png, raw/screenshots/regression/desktop-behind-left.json, raw/screenshots/regression/desktop-behind-left.png, raw/screenshots/regression/desktop-behind-right.json, raw/screenshots/regression/desktop-behind-right.png, raw/screenshots/regression/desktop-idle.json, raw/screenshots/regression/desktop-idle.png, raw/screenshots/regression/mobile-arrival.json, raw/screenshots/regression/mobile-arrival.png, raw/screenshots/regression/mobile-behind-left.json, raw/screenshots/regression/mobile-behind-left.png, raw/screenshots/regression/mobile-behind-right.json, raw/screenshots/regression/mobile-behind-right.png, raw/screenshots/regression/mobile-idle.json, raw/screenshots/regression/mobile-idle.png, handoff.md

## Limits and reruns
No hardware or full suite run. Local Chromium only. The five-second timer is measured from mounted before dynamic import. Runtime errors use console.warn with structured payloads. Test build exposes Phaser for assertions. Pilot and ordinary checks use real builds with no test hook. Web Crypto requires HTTPS or loopback.
Initial harness used Phaser isRunning after teardown and missed synchronous renderer timing (first.log). Switched to loop.running and checked actual detached host. Wait for telemetry before testing Classic to avoid cached bootstrap races. One parallel preview server timed out (startup.log). A shop item assertion failed once (unit-shop.log), and an overlapping rerun stalled in the HTTP suite with Puppeteer (unit-interrupted.log, stopped). Final serial runs supersede these attempts. No shop, server, core or earlier proof edits. Vite emitted pre-existing mixed-import and bundle size warnings.
Use isolated.sh as in handoff.md to regenerate screenshots safely after review. check.py expects test dist on port 4374. The direct recovery command below was used for this task only. Copy arrival, idle and behind-left/right sidecars and frames from the isolated regression root under .agent/tasks/home-field-e2a/raw/screenshots into raw/screenshots/regression for visual comparison.

## Commands
```bash
npm run game:build
python3 .agent/tasks/home-field-e2a-dev/exclusion.py
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production
npm run game:home-field:validate -- --production --closed-pilot
node .agent/tasks/home-field-e2b/pilot.mjs
DATABASE_URL='' SQLITE_STORAGE=tmp/e2b-dev-$$.sqlite PORT=3395 VITE_BACKEND_ORIGIN=http://127.0.0.1:3395 npm run game:start
# in another terminal, then stop the dev server
node .agent/tasks/home-field-e2a/dev.mjs
PLAYWRIGHT_SPEC=home-field-recovery.spec.js npm run game:test:e2e
python3 .agent/tasks/home-field-e2b/check.py
bash .agent/tasks/home-field-e2b/isolated.sh --list
PLAYWRIGHT_SPEC='home-field-{lifecycle,camera,controls,effects,movement,playable,preview,thalla}.spec.js' bash .agent/tasks/home-field-e2b/isolated.sh
npm run game:test
git diff --check
```
