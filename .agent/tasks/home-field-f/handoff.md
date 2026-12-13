# Reproduce F · issue 11
Keep the original raw directory and manifest immutable. Use a separate clean copy at the recorded base with the same nested core, installed dependencies, previous local proofs, approved inputs and grass candidates, plus this folder's scripts. Work from mushroom-master. Never run e2e directly in the shared checkout. Never deploy. The shell scripts overwrite their own F output paths on repeat. Use a fresh F output directory in the copy.

```bash
set -eo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE
export DATABASE_URL=''
f=.agent/tasks/home-field-f
mkdir -p "$f/raw"
bash "$f/run.sh"
node "$f/probe.mjs" 2>&1 | grep -v '^{' | tee "$f/raw/probe.log"
node "$f/network.mjs" 2>&1 | grep -v '^{' | tee "$f/raw/network.log"
node "$f/dev.mjs" > "$f/raw/dev.log" 2>&1
bash "$f/extras.sh"
bash "$f/archive.sh"
shasum -a 256 -c "$f/raw/build.sha256"
shasum -a 256 -c .agent/tasks/home-field-e2b/raw/reviewed.sha256
```

The E2b wrapper copies source, excludes shared evidence, uses fresh DBs and runs npm run game:test:e2e. The optional preview reads only the three original grass PNGs. The dev probe runs npm run game:start on the discovery copy with isolated SQLite and ports 3397/4174. It authenticates before /home?field=1. The pilot probes serve actual tmp/closed-pilot/dist over loopback with development accounts and a unique SQLite DB. Never give the query or preview credit for closed behavior. Each log's first isolated-root line locates its original outputs on this machine. The F archive also keeps the Home Field evidence and test-results locally. Do not publish test material.

For the device gate use device-form.md twice with an authorized private test origin and the exact corrected bundle, no public hosting. Keep pilot defaults off. Repeat both Chromium profiles and all affected gates on the corrected SHA before sign-off. Resolve Classic versus field at cap with product before general availability. C AC6 stays deferred to #12 and no art or rollout approval follows from F.

## A1-fix repeat at a different SHA
Use a separate source copy on the corrected commit. Keep the original F bundle here intact. Copy scripts only into the corresponding task path in the new checkout. Bring E2b and earlier proof files unchanged, dependencies and approved inputs. Run from the new mushroom-master root with FIX_SHA set to the full corrected commit and FIX_MANIFEST to its independently reviewed file list, then run `bash .agent/tasks/home-field-f/recheck.sh`. This wrapper checks E2b tracked files at the historical Git revision and prior evidence on disk, plus the corrected manifest before and after. If a new regression changes suite counts, independently reconcile the new discovery list and update check.py's historical count assertions in that copy. Preserve the old case IDs. Review listener sources again if bundling changes the function signature. Compare exactly one live callback per active Phaser instance and zero after Classic, with no stale callbacks on visibility, no accumulating heap trend, working focus/blur for the live instance, unchanged unrelated handlers, pause, Canvas, reduced motion, recovery and single-run behavior. Repeat independent review on a new immutable manifest. The script does not grant device PASS.
