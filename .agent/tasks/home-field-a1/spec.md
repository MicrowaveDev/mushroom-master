# A1 · Scene lifecycle

Implement the first Home Field session from [the guide](../../../docs/home-field-sessions.md) on e2db7e6. The user requested monitored handoffs and independent review. Only authenticated development Home can opt in. Preserve production, classic Home and the public layout lab. Defer camera framing, walking, final art, portal actions and device certification. Assume Chromium viewport emulation for this development checkpoint. Use the ADR's Phaser 3.88.x.

- AC1. Development Home opt-in loads Phaser lazily. No chunk requests from classic or public preview. Verify authentication guard and production exclusion.
- AC2. Capture fresh mobile 390 × 844 and desktop 1440 × 900 visuals with non-overlap, reachability, visibility and one resizing canvas.
- AC3. Background pauses callbacks and return resumes them.
- AC4. Three exits leave no canvas and no running scene callbacks. Each reopening creates exactly one canvas.
- AC5. Leave during a pending import. Resolving late cannot attach a canvas.
- AC6. Compare engine gzip, ready time, frame timing, renderer including Canvas fallback, and teardown on both viewports.
- AC7. Run game:test, game:build and the focused game:test:e2e lifecycle suite. Save outputs, screenshots, measurements and independent review evidence.
