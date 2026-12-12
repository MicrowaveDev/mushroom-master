# B · #11 · 2d6de9e3e63889fc3414d2f711bec8bf4eece77a

Request — implement only Movement and interaction per docs/home-field-sessions.md and playable plan. A1/A2 PASS, A2 17 hashes verified. Preserve visual centers, use the Pilot event contract. Scope includes navigation, map, validator, development input and renderer, active hero prop, tests, flow docs and local proof. No production, assets, real fights, later stages, ledger, commits or publication. Independent read-only review required.
Assumptions — playable plan supersedes old straight-only tap movement. Use fixed common visible bounds across orientations. Direction is state on the stand-in, final animation and reduced-motion integration belong to E2.

- AC1 Gate centers unchanged, aligned solids, triggers and reachable approaches validated for both gates.
- AC2 Touch tap, hold steering, mouse and keyboard from spawn to both approaches. Ripple, grid detours, grounded marker and no solid crossings. Record traces.
- AC3 Collision clears route, faces cardinal direction and cancels. Show feet, triggers and solids in debug.
- AC4 Redirect mid-walk after tapping behind a blocker. No stale entry. Capture hero and cancel on hero change or disposal.
- AC5 One intent per trigger entry including dwell, exit and reentry. No game service calls.
- AC6 Visible movement bounds, reachability and non-overlap on phone and desktop. Review paired screenshots and frame sequence. Preserve camera alignment.
- AC7 Run game:test, game:build, game:home-field:validate -- --production, focused game:test:e2e and diff checks. Preserve previous evidence.
