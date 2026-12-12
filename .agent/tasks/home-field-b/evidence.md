# B · #11 · Movement and interaction

Base 2d6de9e3e63889fc3414d2f711bec8bf4eece77a plus [reviewed files](raw/reviewed.sha256). [Results](raw/checks.txt) and [proof by criterion](evidence.json).

- AC1 · PASS · Centered gate bases and trigger rectangles. Approach points (1180,536) and (612,536) have clear swept paths from spawn. Negative map mutations rejected.
- AC2 · PASS · Eight spawn walks via tap, held touch drag, click, arrows or WASD. Traces contain positions and targets by frame. Grid detour and visibility pruning tested independently.
- AC3 · PASS · Blocked tap and long-frame collision clear the target and set cardinal facing. Debug shows red solids, cyan triggers and yellow foot.
- AC4 · PASS · Detour interrupted by Arena, then redirected to Journey. Stale ID, hero change and disposal covered by navigation tests.
- AC5 · PASS · Exactly one entry with thalla per browser walk, zero API requests during movement. Dwell, exit, reentry and corner crossing at 8/16/33/1000 ms covered.
- AC6 · PASS · Fixed foot bounds fit the common visible area. Browser checks marker bounds per frame, label separation, exit reachability, rotation and camera projection.
- AC7 · PASS · Game unit suite, build, production asset validation, camera and movement E2E, diff check passed.

## Reproduce

Authenticated development /home?field=1 after npm run game:start. Add &fieldDebug=1 for geometry. For automated proof use these commands from the repo root with the temporary camera spec path free. The camera spec copy changes only the screenshot destination to preserve A2. The combined Playwright command regenerates [screenshots and sidecars](raw/screenshots/) including mobile-1 through mobile-3, desktop-1 through desktop-3, debug and debug-laptop. Movement alone uses PLAYWRIGHT_SPEC=home-field-movement.spec.js npm run game:test:e2e.

```sh
npm run game:test
npm run game:build
npm run game:home-field:validate -- --production
sed 's@home-field-a2/raw@home-field-b/raw@g' tests/game/home-field-camera.spec.js > tests/game/home-field-camera-b.spec.js
PLAYWRIGHT_SPEC='home-field-{movement,camera-b}.spec.js' npm run game:test:e2e
mv tests/game/home-field-camera-b.spec.js tmp/home-field-camera-b-$$.js
git diff --check
```

## Handoff

Use the game emitter and walk.nextId for increasing field-target IDs per mount. Entry uses the captured hero. A redirect invalidates the previous request, including any pending consumer. D/E1 own controls and game-service actions. Red marker only. The labels move above the gates on approach. No real run, production activation, final art, device claim or full game E2E suite. Chromium touch emulation and desktop only. Existing bundle warnings remain.
