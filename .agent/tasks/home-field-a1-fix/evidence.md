# A1-fix · #11
Base c36b3df50258bc31bfc79737731ad1020adb2945 plus raw/source.sha256. Reproduction in handoff.md. All measurements local. No user flow contract changed.

## AC1 · PASS
python3 .agent/tasks/home-field-a1-fix/inputs.py verified 159 E2a and 56 E2b hashes against historical code and current evidence, and 301 F hashes (raw/history.log). Separate copies for unit, browsers and final closed build. raw/copy-check.log matches the five current files in each. Earlier evidence remains in place.

## AC2 · PASS
Phaser 3.88.2 Game.start calls a private handler with an anonymous emitter closure, no removal and direct property assignments. The local rendered-game override keeps postBoot, loop and internal events. A single controller releases all three DOM bindings synchronously before deferred destroy. Pending destroy still starts the loop for Phaser teardown but skips attaching callbacks. Vue drops renderer and unsubscribe closures after disposal. Recheck the protected hook on Phaser upgrades.
Lifecycle regression observes real emissions before and after destroy over three cycles per renderer and profile. Recovery covers late image and import after timeout. raw/e2e.log, raw/desktop.json, raw/mobile.json and heap.mjs show one game at 0/5/10 and none after exit. See problems.md for the earlier result.

## AC3 · PASS
The game uses independent focus and blur listeners. The lifecycle spec checks hasFocus and exact events, retained earlier and newer window properties and stopped scene updates. raw/dev.log records 0 hidden and 21 resumed draws under game:start and no field bindings on Classic. Both compiled profiles rendered 0 then 33 frames in synthetic 550 ms intervals. The probe also verifies an unrelated visibility listener survives, so the logged total is 2 on Home and 1 after disposal.

## AC4 · PASS
confirmAbandonRun refreshes after the mutation. Home then requires another fresh GET. handleRunComplete previously navigated while refreshBootstrap was awaiting public catalogs, so stale readiness started a scene, then resetting readiness dropped it before the fresh mount. Invalidate synchronously before Home. Keep both refreshes, their child requests and the ready gate. The playable regression holds app-config, requires no stage and no assets yet, checks 14 unique paths once ready, HUD balances, spawn and single mutation pair. See raw/e2e.log and raw/screenshots/{mobile,desktop}-return.{json,png} from bash .agent/tasks/home-field-a1-fix/e2e.sh as detailed in handoff.md.

## AC5 and AC6 · PASS
node .agent/tasks/home-field-a1-fix/probe.mjs serves actual closed-pilot dist over loopback with local Thalla. raw/build.sha256 binds raw/desktop.json (1440×900) and raw/mobile.json (390×844 touch). Nine prep → Back returns and final abandon → Home in one warm document. Each profile had one start, one run ID, 14 unique paths per return, two final bootstraps, active runs zero, used one. CDP matched one each HIDDEN/VISIBLE, BLUR and FOCUS callback at all eleven active samples and none after Classic. No canvas after exit. Heap snapshots counted objects owning fieldAssets, failField and loop together. Snapshot contents stayed in memory.
Total post-GC JS heap fluctuated and rose from 9.43 to 12.05 MB desktop and 9.51 to 12.09 MB mobile, then 11.54 and 11.59 MB on Classic. This does not establish a flat total heap or attribute growth to Phaser. Recheck longer sessions in F. No physical Telegram claim.

## AC7 · PASS
npm run game:test passed 673/673 on the final rerun, including cases 249 and 365 that failed in raw/previous/unit-concurrent.log. Cause of intermittent failures unknown. See problems.md. npm run game:build and npm run game:build -- --mode closed-pilot passed, with existing chunk size and dynamic import warnings. Ordinary build emitted no scene. All 691 closed files verified. See raw/unit.log, build.log, closed.log, build-check.log. bash .agent/tasks/home-field-a1-fix/e2e.sh passed 31/31 including camera, Canvas, late imports and recovery. dev.mjs passed. python3 .agent/tasks/home-field-a1-fix/check.py reconciled results. Full suite and physical Telegram deferred to F.
