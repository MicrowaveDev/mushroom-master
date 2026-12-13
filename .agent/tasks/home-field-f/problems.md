# Open findings · F · 514b2db1
## AC5 desktop · FAIL · P1 cumulative Phaser callbacks
Reproduce from the repo root using handoff.md and probe.mjs. Authenticate local Thalla in closed-pilot, reload once for warm measurement. Enter Arena, wait for prep-ready, browser Back. Resume and go Back eight more times. Resume once more, abandon with penalty and choose Home. Switch to Classic without reloading. Use DevTools `getEventListeners(document).visibilitychange.map(x=>x.listener.toString())` in the same document after each Home. Match Phaser by the HIDDEN/VISIBLE emitter in the function body. See raw/desktop.json rounds, requests, prep, budget and raw/probe.log.

Expected one active Phaser callback and no retained field callbacks after disposal. Actual Phaser counts 1,2,3,4,5,6,7,8,9,10,12. Classic retains 12 with zero canvas. A full reload to forced Classic clears all. The separate syncVisibility count is one while mounted and zero on exit. Heap after GC rises from 10,321,160 to 12,823,260 bytes and fluctuates. This alone cannot attribute retained bytes to Phaser. The callback count directly establishes the leak.

Affected web/src/home-field/mountField.js:224,256–275 and Phaser src/core/VisibilityHandler.js:65–75 installed via node_modules. game.destroy(true) removes neither this document callback nor the dependency's assignments to focus/blur. Count growth concerns document callbacks. Window properties are assignments, not a measured accumulating list. A1-fix should own lifetime of each Phaser visibility binding, release it on normal and partial teardown, preserve unrelated listeners and avoid clobbering newer window handlers. Add an automated repeated navigation assertion, then rerun the new-SHA gate. Investigate the last return separately. It shows two bootstrap GETs, two sets of 14 asset requests and two extra Phaser bindings, while only one canvas remains. Do not infer duplicate run creation.

## AC6 mobile Chromium touch · FAIL · P1 same defect
Repeat AC5 at 390 × 844 with isMobile and hasTouch true. See raw/mobile.json rounds 0–10, disposed and classic. Expected exactly the same teardown contract. Observed the identical growth and 12 retained listeners, heap 10,321,120 → 12,816,752 bytes. Same affected files, repair and retest. No product patch in F.

## AC7 Telegram iOS · UNKNOWN
raw/devices.log records a paired iPhone with Developer Mode off, CoreDevice 10005. No authorized private Telegram test URL or usable device instrumentation. Expected a physical WebView run with the original measurements, actual background transitions and rollback. Provision authorized testing and complete device-form.md on the corrected SHA. No settings changed. No identity, device serial or account data required.

## AC8 Telegram Android · UNKNOWN
raw/devices.log records no Android over USB and no available adb. No physical Android Telegram run. Provide authorized hardware and the private pilot with inspection access. Repeat device-form.md including lower-end 30 FPS comparison on a suitable phone. No product fix inferred from missing hardware.
