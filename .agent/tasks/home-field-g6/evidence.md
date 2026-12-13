# G6 · interaction audit · #11

8bc0655a0f1fd9e0acd890c6460e92852b5eab73 plus raw/product.sha256. Proof paths relative to raw/. Read adjacent JSON before PNG. Show audit/390-idle.png.

## AC1 · PASS
F availableQA and G1–5 passed. Verified previous task hashes before and after the disposable clone. Authenticated dev entry, draft digest, Journey and Classic teardown passed.

input.log · auth.log · tested.log · ../check.sh · ../smoke.mjs

## AC2 · PASS
Touch tap on grass at 390 and ArrowRight at 1440. Prompt, settled idle, visible step and second-by-second frames through 5 s. Zero starts. Blocked movement preserves the hint. Frame labels measure capture request times from observing the prompt. Coordinates logged after capture.

audit.log · audit/{390,1440}-{prompt,idle,step,2s,3s,4s,5s}.png · field.log · sidecars.log

## AC3 · PASS
Both sizes retained English on reload with no hint. Journey dismissed without a start. One solo request through prep and Back to Continue. Playable suite also covers resume, abandonment and refreshed totals.

audit.log · audit/{390,1440}-{reload,return}.png · field.log

## AC4 · PASS
Native Tab order, named action and daily description, focus isolation and restoration, Escape and simulated Back passed. Insets, rotation, hit areas, blocked commands and both reduced preferences passed. Narrow balances fit. Arrival glow and arrow isolation merit observation in the study. No runtime corrections needed.

audit.log · audit/{320,480}-balances.png · camera.log · screenshots/{390,1440,short-insets,insets}.png · field.log · ../handoff.md

## AC5 · PASS
Separate protocol and G7 measurement contract prepared. No participant results, physical Telegram validation, release decision or G7 execution.

../novices.md · ../handoff.md

## AC6 · PASS
673 unit, 69 browser (3 audit + 2 camera + 64 field), validation, build and 65 screenshot pairs. Existing bundle warnings. Full suite deferred to G7.

unit.log · audit.log · camera.log · field.log · validate.log · build.log · sidecars.log · product.sha256

## Reproduction
Run the first command in a disposable evidence checkout. It wraps the isolated checks below through sidecars. Keep historical output directories untouched. Review tracked edits with git diff --check.

~~~sh
bash .agent/tasks/home-field-g6/check.sh
PLAYWRIGHT_SPEC=home-field-audit.spec.js npm run game:test:e2e
npm run game:home-field:validate -- --check-connectors --check-edge-profiles
npm run game:build
npm run game:start
PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
PLAYWRIGHT_SPEC='home-field-{controls,first,effects,thalla,movement,lifecycle,playable,recovery}.spec.js' npm run game:test:e2e
npm run game:test
node .agent/tasks/home-field-g6/sidecars.mjs
git diff --check
~~~
