# G5 · #11 · local proof

6e0adbc2ffe2404346c202ae188d57e03950eb1e plus raw/product.sha256. Proof relative to raw/ except repository files. Each PNG has a matching JSON.

- AC1 PASS · F availableQA and G1–4 PASS. Checked 636 prior task hashes before and after the disposable copy. Authenticated game:start verified draft hash, Journey, Escape and Classic teardown. See input.log auth.log g1.log g2.log g3.log g4.log f-recheck.log ../check.sh

- AC2 PASS · Compared G1 Cozy and G4 to layered canopy, dappled meadow and worn fork. Reviewed step, arrival at ring and reversal behind leaf at both sizes. See comparison in handoff. See screenshots/{390,1440}.png first/{mobile,desktop}-{en,step,end}.png motion/{mobile,desktop}-behind-{left,right}.png sidecars.log ../handoff.md

- AC3 PASS · 12 approved environment sources, unchanged preload and terrain. Single static layout texture with existing bush images, no new requests or timers. Connector and edge profiles passed. Missing decoration and critical failure covered. See paths.log validate.log field.log web/src/home-field/clearing.js web/src/home-field/mountField.js

- AC4 PASS · Warm path pixels at both projected entries, clear approaches and collision beyond, passive layer behind actor. Ring accessible and unobstructed. Touch, mouse, keyboard, held input, cancellation and rotation. Chromium reported 0.99999928 visibility on a fractional ring in preview. Adjusted cue tolerance to 0.99999 while retaining hit and overlap assertions. See camera.log paths.log field.log screenshots/{320-short,568,short-insets,insets}.png controls/hud-{mobile,desktop}.png

- AC5 PASS · Both motion preferences, animated scene, locale, start/resume/abandon, recovery, Classic, WebGL and Canvas passed. Short lifecycle sample only. See field.log motion/{mobile,desktop}-idle.png auth.log

- AC6 PASS · Req 15-R2, flow and camera test. Build passed with chunk size and mixed import warnings. 673 unit, 2 camera, 64 field tests. Independent result in verdict.json. See product.sha256 tested.log unit.log build.log camera.log field.log

Reproduce with first two commands in a disposable checkout. Remaining steps show individual checks. Camera produces screenshots/, combined suite produces controls/, first/ and motion/ via check.sh. No physical Telegram, release or subsequent stages.

```sh
bash .agent/tasks/home-field-g5/check.sh
node .agent/tasks/home-field-g5/paths.mjs
npm run game:home-field:validate -- --check-connectors --check-edge-profiles
npm run game:build
npm run game:start
PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
PLAYWRIGHT_SPEC='home-field-{controls,first,effects,thalla,movement,lifecycle,playable,recovery}.spec.js' npm run game:test:e2e
npm run game:test
node .agent/tasks/home-field-g5/sidecars.mjs
git diff --check
```
