# E2a · #11 · cebd2687c5b079bedf47fd6dcc784bddc0e69732 + raw/reviewed.sha256
The human decision recorded in spec.md scopes acceptance to the closed pilot. No global change of approval. Paths below are relative to this task. Commands run at mushroom-master root. See handoff.md for launch and E2b.

 AC1 PASS E1 and E2a-dev PASS. C blocked with gait deferred. 193 + 107 input hashes checked. 15-V evidence bound to exact approval, modified bytes rejected. raw/check.log raw/dev.log

 AC2 PASS Closed build validates Thalla and 12 assets, atlas mapping and review. Test atlas and PNG match pilot. Tampering fails. Ordinary output and shared public exclude candidate. No server change. raw/pilot.log raw/ordinary.log raw/exclusion.log raw/check.log

 AC3 PASS Live tap moves on the first ripple frame, drops gathering and pulse. Initial reveal, settle, pulse and short return. raw/interrupt.json raw/mobile.json raw/desktop.json raw/mobile-back.json raw/desktop-back.json

 AC4 PASS Four facings and directional idle, blink, depth reversal, matching foot and shadow. Existing gait excluded. raw/mobile.json raw/desktop.json raw/regression/thalla/mobile.json raw/regression/thalla/desktop.json

 AC5 PASS Sway, drifting motes, Journey rustle, successful Arena flare and 409 retry. raw/mobile.json raw/desktop.json raw/regress2.log

 AC6 PASS Each source alone, still scene across teleport and no exit flare. raw/app.json raw/system.json raw/motion2.log

 AC7 PASS Back from real solo prep to one canvas and 18 particles. Old loops stopped. Settings wins during start, resume and delayed start response. Resume and abandon via isolated database. raw/motion2.log raw/regression/playable/mobile.json raw/regression/playable/desktop.json raw/regress2.log

 AC8 PASS 672 unit, 35 regression and 8 motion tests pass. Geometry assertions in camera, controls and playable. 52 sidecars checked. View mobile and desktop arrival, idle, behind-left/right, blink, open-eyes, transition PNGs in raw/screenshots. raw/unit.log raw/scripts.log raw/regress2.log raw/motion2.log raw/check.log raw/pilot.log raw/ordinary.log

## Reproduction

- `npm run game:test`
- `npm run scripts:docs:check`
- `npm run game:build -- --mode closed-pilot`
- `npm run game:build`
- `python3 .agent/tasks/home-field-e2a-dev/exclusion.py`
- `bash .agent/tasks/home-field-e2a/regress.sh`
- `PLAYWRIGHT_SPEC=home-field-effects.spec.js npm run game:test:e2e`
- `python3 .agent/tasks/home-field-e2a/check.py`

Regression wrapper redirects previous specs including camera into this task only. Initial motion harness interrupted (raw/effects.log) because the left pose resumed before reversal. Final motion2.log uses postrender holds for screenshots, with no pause in live interruption. No physical devices, eligibility or rollout tested.

Initial independent review requested changes to AC2 and AC7 (problems.md). Final logs motion2.log and regress2.log supersede the first run. Regression ports 3328/4378 isolate SQLite from motion ports 3321/4374. The 15-V source is bound through its recorded capture and SHA, plus hashes of both C clean field views, candidate, viewer and prior manifest. The extra Settings tests exercise unmount while a transition is in progress and before the start response arrives.
