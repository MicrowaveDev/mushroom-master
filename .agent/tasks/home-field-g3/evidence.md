# G3 · #11 · local checks

Base b234d162c292a5e38cf43316551979d1cca13fca plus raw/reviewed.sha256. Paths relative to raw/.

- AC1 PASS · G2 base checked before edits. G1 and G2 PASS and F availableQA PASS. 26 + 121 + 265 archived hashes verified before and after. Local authenticated Thalla, keyboard Journey, Escape, Classic and canvas teardown passed. APFS clone removed. See base.log, input.log, g1.log, g2.log, f-recheck.log, auth.log
- AC2 PASS · Measured canvas, gate alignment, reachability, rotation, Telegram insets and separate controls passed. Floating profile and balances, menu, Arena, Journey · Soon and daily usage without header strips. See camera.log, screenshots/{390,1440,320-short,short-insets,insets}.{json,png}, controls/hud-*, sidecars.log
- AC3 PASS · Stats, locale save and preserved hero/scene, nested Telegram Back mock, Escape, focus and Classic verified on both sizes. See controls.log, controls/{stats,menu,journey}-*, screenshots/insets.*, field.log
- AC4 PASS · Touch, backdrop, Tab, focused HUD keys, held movement, captured drag across menu and stale Arena event. No unintended run. Field press restored keyboard control. See controls.log, field.log, motion/bounds.json, motion/screenshots, ../problems.md
- AC5 PASS · Mock duplicate, retry, locked new/active, empty picker and real solo, resume, abandonment, navigation during request, reduced motion and fallback passed. Short retry leaves both gates reachable. See controls.log, controls/{locked-*,retry-*}, field.log, e1/, e2a/
- AC6 PASS · 673 game tests, production-mode local build and 2 + 8 + 52 targeted Playwright tests passed. Requirements 15-B/F/J/M and user flows updated. Independent decision recorded separately in verdict.json. See unit.log, build.log, camera.log, controls.log, field.log, tested.log, sidecars.log, ../handoff.md

Run from mushroom-master in a disposable evidence checkout. The wrapper runs npm run game:build, npm run game:start via smoke.mjs, PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e, controls, npm run game:test and the remaining six field specs. Final run staged outputs in current/ before copying into raw/. Synced the effects test in the isolated clone before its suite ran. See tested.log. All screenshot PNGs have matching JSON. Build warnings about chunk size and ArtifactGridBoard dynamic import remain. Earlier failures and interrupted run are documented in problems.md. Full suite, performance, novice trial, physical Telegram and #12 are outside G3. No release.

```sh
PLAYWRIGHT_TEST_BACKEND_PORT=3347 PLAYWRIGHT_TEST_FRONTEND_PORT=4399 bash .agent/tasks/home-field-g3/check.sh
node .agent/tasks/home-field-g3/sidecars.mjs
git diff --check
```
