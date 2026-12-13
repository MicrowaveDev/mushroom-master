# G7 · Immersive Home · #11

Local Chromium matrix on cbf720c3a8ffaa083c19f2c3e056a79347bfc6f1. [Commands and physical handoff](handoff.md) · [machine-readable results](evidence.json) · [reviewed hashes](raw/reviewed.sha256). No runtime or public configuration change. No claim about real Telegram devices or first-time users.

## AC1 · inputs and builds

F availableQA and G1–6 including G5a accepted. raw/input.log and raw/{before,after} check the prior manifest digests and 990 task entries. G5a clearing.js verified inside the disposable copy. The read-only comparison to a05649e verifies 24 upright side draws within ±0.14 radians at 390×844, 1440×900 and 568×320, zero with missing foliage and unchanged remaining draw commands. G6 vs G5a screenshots reviewed after sidecars. The dark edges now rise over the amber and violet mushrooms. The path, hero and sprouts remain legible.

Both production validations passed, closed with the Thalla exception only. Ordinary [687 files](raw/ordinary.sha256), digest ea71546672c83293d55f23a19b8a7950df313be9a934a9fc8b10477a5a360253. Closed [691 files](raw/build.sha256), digest 8508c742edc29a62b151b81c8f96ce75653c3a347ccc4ea2f6ea6ed68804d757. Verify from distribution source root with shasum -a 256 -c. Existing mixed import and chunk size warnings. F recheck rebuilt from 0e88141 with 691/691 files matching digest 9acce0531a8e658cec66124b963739e1df6ece2ce2b92b617b2ae0ee8ad85beb. Nine frontend source differences in raw/source.log. Scene JS hash 2976762c… → 81aee020…, gzip 328.80 → 330.99 kB. CSS a4ff2245… → f0feeff8…, gzip 1.54 → 2.06 kB. All 33 closed field assets match F. Ordinary has the original Thalla sheet and no pilot atlas or lazy field chunk. Closed and Playwright share the B3 sheet, atlas and environment. Test mode JS includes instrumentation.

## AC2–3 · recovery and runs

raw/dev.log verifies npm run game:start with isolated login, /home?field=1, draft hash 4a55ad50…, keyboard Journey, Escape and menu → Classic teardown. raw/pilot.log covers empty selection and picker, disabled query, approved and unapproved, unsupported, fresh forced and ordinary build on an enabled server. Forced bootstrap on both closed profiles gave one forced warning, no scene or field request, and reachable Classic Start. Recovery and lifecycle specs include schema, import, atlas, corrupt art, gate, hero, grass, renderer, deadline and late callbacks. Missing leaf on Canvas emits once. In closed WebGL, aborting bush_cluster_dark_01.png drops the dark canopy, logs its ID and path once, keeps movement and action reachable. Canvas works without WebGL.

Controls, movement, playable, audit and Thalla specs cover duplicate activation, rejection/retry, hero switch, collision and facing, daily cap with active run, Journey localization, Telegram Back mock, no MainButton and return. Closed Journey makes zero requests. Each series has one start, one prep ID, one abandonment. Fresh state has Thalla, zero active runs, one used battle. In raw/screenshots/isolated/full/tasks/home-field-e1/raw/{desktop,mobile}.json both balances are zero, daily 1/10 and spawn (896,760) facing up. Classic resume at cap remains a product decision.

## AC4 · scene and movement

Read adjacent JSON before PNG in raw/screenshots/{desktop,mobile}. Arrival glow, idle hint, both gates, menu, HUD and battle action fit. walk0–5 and lane590/lane1200 show movement. On mobile the initial frame-count reversal was early. The separate depth-{desktop,mobile} series waits for the projected sprout before reversing. See approach160/480/700/960, reverse and clear. Names give target offsets. PNG encoding delays vary, so use actual sidecar times and the separate instrumented home-field-e2a/raw traces for grounded motion and bidirectional overlap. Journey opens its modal, Arena approach leads to prep, resume and return show changed actions. Classic trial click may scroll. System and account reductions change pixels on movement then hold the same hash 900 ms later. Rotation, insets, non-overlap, focus, keyboard, touch, language and saved movement guidance are covered by camera, controls, first and audit. No flow change.

## AC5–6 · real closed distribution, simulated profiles

macOS 15.7.7, Mac15,10 Apple M3 Max. Headless Chromium 146.0.7680.153. Navigation start to ready canvas, fresh context then reload. One WebGL clear timestamp per animation frame. Thirty alternating commands, new CSS projection on each input. Distinct first arrival and learned visits. Absolute timing is host-dependent.

|Profile|Cold / warm ms (F → G7)|Elapsed ms, draws|Mean FPS (F → G7)|p50 / p95 / max ms (F → G7)|Hidden / resumed draws over 550 ms each|
|---|---|---|---|---|---|
|1440×900|511.7 / 237.5 → 439.0 / 245.7|30000.9, 3601|60.001 → 120.034|16.7 / 17.5 / 21.9 → 8.3 / 9.2 / 13.8|0 / 66|
|390×844 touch|385.4 / 212.2 → 343.6 / 292.6|30001.4, 3600|60.006 → 119.968|16.7 / 18.3 / 18.8 → 8.3 / 9.3 / 16.5|0 / 67|

Both exceeded 60 and 30 in these windows. F sampled roughly 60 Hz, G7 roughly 120 Hz. The different cadence cannot establish a twofold speedup or physical display performance. Synthetic visibility pause, no physical backgrounding. Cache-disabled limited (1.8 MB/s, 180 ms) ready in 14.77 / 14.77 s desktop/touch vs F 14.80 / 14.77. Moderate (4.5 MB/s, 90 ms) 6.42 / 6.05 vs 6.05 / 6.07. Severe (350 kB/s, 300 ms) Classic at 62.40 / 62.05 vs 62.42 / 62.09 from navigation. One timeout 5007 / 5011 ms after mount. Start reachable, some portraits still loading. See raw/network.log and limited, moderate and severe sidecars.

## AC7 · retention and requests

raw/{desktop,mobile,long-desktop,long-mobile}.json and raw/check.log. Cold and warm each issue one scene JS, one CSS and 14 versioned field requests. Within each document all 120 returns request 14 distinct paths once each, no repeated scene import. The two final bootstrap GETs precede that single set. Request counts include cache validation. Ten trips per short profile and another 50 each in fresh contexts. Back to Home after start and every resume except the final abandonment. CDP GC at each Home, snapshot every five and at disposal. Only aggregate counts and game paths retained. Heap matcher requires fieldAssets, failField and loop. One distinct game per sampled Home, one canvas, one Phaser visibility, blur and focus binding each. Independent bindings survived. After Classic the game, canvas and all three Phaser bindings were absent, zero games again after 3.5 s. Twenty viewport swaps per long profile preserve game ID and return to original counts.

|Profile|Short heap 0 → 10 bytes|Long heap 0 → 10 → 50 → settled Classic|Nodes / listeners at 5–49|Heap / code shallow delta 15–45|
|---|---|---|---|---|
|Desktop|10577360 → 12885556|9558136 → 11910088 → 12879956 → 12454184|387 / 176|+402840 / +383432|
|Touch|10591960 → 12888464|9510004 → 11919680 → 12904780 → 12512776|387 / 183|+354016 / +335576|

F long heap deltas were +488256 / +449696, steady nodes 347, listeners 161 / 168. G7 arrays and closures have zero shallow-byte delta, objects +160 / −224. Resident cost increased. Live WebGLTexture 82 → 115 desktop and 64 → 67 touch vs F, stable across sampled returns then zero. ArrayBuffer 170 → 68 after disposal as in F. The 896² clearing surface adds ~3.06 MiB raw RGBA vs 256² per surface. No direct GPU byte measurement. Heap grows largely alongside code and stays above initial after exit. No evidence of accumulating scene instances, textures or listeners.

## AC8 · reproducibility and risk

673/673 game units. Discovery found 126 tests in 22 files vs F's 118 in 20. Default 125 passed without retries, one opt-in candidate preview skipped. Separate camera 2/2 and candidate 1/1 passed. The legacy candidate captures at 375×667 and 1280-wide serve only the opt-in check. Visual acceptance uses closed 390×844 and 1440×900. See raw/{unit,list,full,camera,candidate}.log and test-results/.last-run.json per job. The only test.skip is home-field-candidate-preview.spec.js. Full isolated effects traces contain 33/1222 desktop and 19/848 touch frames behind the foreground with both directions represented. Test folders are disposable. Only selected local proof is kept.

A parallel load comparison alternated F and G7 in the same browser with eight fresh contexts per profile and build. Median cold/warm in ms under variable concurrent load in [paired-loaded.json](raw/paired-loaded.json) was desktop 934/549 → 903/861 and touch 580/394 → 626/465. Desktop cold varied from 646 to 2484 ms on G7 alone. The first baseline assembly lacked docs/home-field-closed-pilot.json. Copying docs and verifying the entire F distribution resolved that setup error. The initial comparison rejected warm 304 revalidation. paired.mjs now checks 200 cold, 200 or 304 warm, expected lazy chunk and actual visible-ready stage in both cases. Repeated the whole comparison.

After all browser suites stopped, [another eight alternating pairs](raw/paired.json) per profile confirmed a readiness regression. Desktop F → G7 medians cold 250.50 → 299.45 ms (+48.95), warm 232.65 → 296.65 (+64.00). Touch cold 247.20 → 295.75 (+48.55), warm 208.45 → 272.50 (+64.05). Fresh context means empty browser cache within a running browser process. Warm reload used 304 revalidation. No startup failure. This added local cost and higher live texture count warrant profiling launch work and memory on hardware. There is no sub-second acceptance threshold in the plan. No broken run, inaccessible control or cumulative scene leak reproduced. No product fix made. Rebuild and repeat against any optimization.

Author assessment PASS for AC1–8 locally. Physical iOS and Android, human novice target and expansion remain unverified. See handoff.md for the form and exact build. The independent decision is in verdict.json.
