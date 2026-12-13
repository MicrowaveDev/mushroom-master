# #11 · repeat F at 0e88141b815beefce1a7a9a1a5c261d2622f9d57

Keep this recheck and original F immutable. Reproduce only in a separate clean checkout at the fixed revision with installed dependencies, the pinned nested core, earlier local proofs and approved grass preview inputs. Bring this folder's scripts and spec, start with an empty raw directory. From mushroom-master run sequentially.

```bash
set -eo pipefail
f=.agent/tasks/home-field-f-recheck
mkdir -p "$f/raw"
bash "$f/start.sh"
bash "$f/suite.sh"
bash "$f/measure.sh"
bash "$f/finish.sh"
```

start.sh verifies inputs using the reviewed A1-fix verifier and fixed manifest, then creates a disposable source copy without the root .env, DBs or earlier task directories. Both builds precede game:test to avoid generated gacha files. Compare the five source hashes via `cat .agent/tasks/home-field-a1-fix/raw/source.sha256 | (cd "$(cat "$f/raw/root.log")" && shasum -a 256 -c -)`. suite.sh compares all closed hashes with A1-fix. It runs E2b's local pilot and isolated wrappers, including the separate opt-in preview with read-only grass inputs and PLAYWRIGHT_SPEC=home-field-camera.spec.js. Never run e2e directly against the shared evidence tree. dev.mjs runs npm run game:start from the discovery copy with ports 3397/4174 and a unique SQLite file, then authenticates before /home?field=1.

measure.sh runs probe.mjs, network.mjs and long.mjs against the actual closed dist with an isolated Express backend on loopback, fresh SQLite and synthetic sessions. No Telegram credentials, public route or production service required. probe.mjs creates screenshots and JSON sidecars in raw/screenshots/{desktop,mobile}. network.mjs adds limited, moderate and severe pairs after the field actually mounts. The Playwright test-mode captures and prep/motion traces are archived separately under raw/screenshots/isolated/full/tasks. finish.sh copies results back and checks manifests, field path uniqueness, Game instance counts, listeners, request order, cold/warm, rollback, frame data and screenshots. For existing evidence run only `python3 .agent/tasks/home-field-f-recheck/check.py` and `shasum -a 256 -c .agent/tasks/home-field-f-recheck/raw/reviewed.sha256`. The build manifest itself is relative to the disposable root in raw/root.log. Output manifests and archived evidence are portable with their corresponding local files. Do not publish the raw directory.

## Remaining physical gate
Repeat device discovery using CoreDevice, USB inventory and Android platform tools without storing device names, account identifiers or serials. Use device-form.md once per actual device. Obtain an authorized, private Telegram Mini App HTTPS origin with the same verified closed bundle, Web Crypto, isolated test backend and private test credentials. No public deployment. Test real background/resume, Telegram Back, 60/30 FPS targets, ten returns and heap/listener checks including Classic before reload. Keep the two bootstrap synchronizations on the last return, then exactly one set of 14 paths. Record native device and WebView versions, timings, traces and fresh rollback. Extend memory sampling if needed. Recheck independently before a closed pilot decision. Preserve global production defaults, #12 gait deferral and the daily limit difference.
