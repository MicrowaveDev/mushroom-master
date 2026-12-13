# E2b → F · #11
Run from mushroom-master at the coordinator's integrated E2b SHA. Record git rev-parse HEAD and compare against raw/reviewed.sha256. Ignored screenshots and logs are local. Preserve this checkout and all earlier proof. No rollout. Production defaults stay false. Only Thalla B sheet 3 (4a55ad50…) has the closed exception. C AC6 remains deferred to #12.

## Commands for F
Use a fresh shell with no database or pilot overrides. Run serially. The full suite is for F only.

```bash
set -eo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER
export DATABASE_URL=''
e=.agent/tasks/home-field-e2b
f=.agent/tasks/home-field-f/raw
mkdir -p "$f"
git rev-parse HEAD
shasum -a 256 -c "$e/raw/reviewed.sha256"
npm run game:home-field:validate -- --production
npm run game:build
npm run game:test
npm run game:build -- --mode closed-pilot
npm run game:home-field:validate -- --production --closed-pilot
node "$e/pilot.mjs" 2>&1 | grep -v '^{' | tee "$f/pilot.log"
bash "$e/isolated.sh" --list | tee "$f/list.log"
bash "$e/isolated.sh" 2>&1 | tee "$f/full.log"
shasum -a 256 -c "$e/raw/reviewed.sha256"
```

The wrapper makes a fresh temporary source copy without .agent, .env, DBs or dist, links installed dependencies, then runs npm run game:test:e2e in that copy. It prints the isolated root on line one. Archive relevant outputs from its .agent/tasks and test-results under F. The wrapper keeps the temporary root for inspection. Do not run the unwrapped suite in the shared checkout. For isolated repeats use PLAYWRIGHT_SPEC=home-field-camera.spec.js bash .agent/tasks/home-field-e2b/isolated.sh or substitute home-field-recovery.spec.js. Discovery currently lists 118 tests in 20 files, including opt-in cases. Discovery is not an execution count.

## Build and rollback
pilot.mjs serves tmp/closed-pilot/dist on loopback with a fresh SQLite database and real bootstrap. It toggles HOME_FIELD_FORCE_FALLBACK=true in the test process, reloads the authenticated Home with cached state, checks forced telemetry, zero engine requests and classic Start, then tests unsupported and unapproved selection and ordinary dist. It closes automatically. To inspect interactively run these in separate terminals, leaving 3395 and 4395 free.

```bash
DATABASE_URL='' SQLITE_STORAGE="tmp/field-f-$(date +%s).sqlite" PORT=3395 HOME_FIELD_ENABLED=true HOME_FIELD_FORCE_FALLBACK=false npm run game:start:backend
```

```bash
VITE_BACKEND_ORIGIN=http://127.0.0.1:3395 npx vite preview --mode closed-pilot --config web/vite.config.js --host 127.0.0.1 --port 4395 --strictPort
```

Authenticate locally at http://127.0.0.1:4395/home. Check no selection → picker, select Thalla and return from prep. For manual rollback restart the backend with the SAME SQLite filename and HOME_FIELD_FORCE_FALLBACK=true, then reload /home. For the separate development prototype use npm run game:start and /home?field=1 after authentication. This query never enables the closed or ordinary build.

Use an authorized closed HTTPS context for actual Telegram devices (Web Crypto for atlas integrity). No public deployment. The isolated Playwright build exposes instrumentation, the pilot does not. Record device IDs/models without personal data, cold/warm start, 30s frame times against 60/30 targets, ten returns, memory trend, both reduced-motion settings, requests, captures and traces per sessions F. No hardware sign-off here. Keep the daily-limit difference between Classic and field open.
