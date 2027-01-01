# Asset history checks

- AC1. Before cleanup the independent filesystem count matched assets:status for all 78,062 regular paths. 136 artifacts, 34 season entries, 12 Home Field objects, seven heroes and one separate pilot. Recheck with npm run assets:status.
- AC2. Used a temporary Git checkout with the real spore_needle approval and production PNG. Two synthetic sources with identical content produced separate attempts. Registered both. Preview reported two protected fresh attempts with zero eligible bytes. Applying that preview left both PNGs and originals in place.
- AC3. The Python suite exercised a simulated 14-day boundary, changed approval, staged restart, receipt recovery, replaced PNG, links, tracked files, pins, malformed records and repeated cleanup. The independent reviewer reproduced three unsafe cases before repair and verified them after repair.
- AC4. See the [restoration maps](../../../docs/asset-retention-plan.md#restore-local-history). The 109 duplicate motion pairs retained their final counterparts. Both ART-Q2 build fragments need restoration before historical replay. Each of the 292 removed build files matched a reachable Git blob. QA expiry rules were unchanged.
- AC5. Run node --test tests/game/asset-retention.test.js tests/game/script-surface.test.js and npm run scripts:docs:check. The new suite passed 13 isolated cases. The manifest covers 90 commands. See problems.md for failures outside the changed surface.

The coordinator also restored all 510 map entries into an empty temporary
directory using exclusive creates. Read-back SHA-256 and length checks
passed for every file. The temporary restore was removed.
