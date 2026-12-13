# UI-C2-HUD → C2 integration · #11

The earlier visual pass is scoped to the closed pilot on 7e78cc9. Keep field-hud.css imported via woodland-type.css after woodland-surfaces.css when integrating H18.0. No change to the scene, shop, workshop, API, core, flags or deployment. Coordinate the ledger with the UI lead. Recheck the combined tree after C1 including overlay transitions, fine pointer, insets and real Telegram devices. The workshop critique goes to B1.

Use a fresh macOS APFS checkout of this revision with dependencies and populated core. In that disposable copy move raw/reviewed.sha256 outside the task first. From the Mushroom root run both commands in order.

    env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/ui-c2-hud/check.sh before
    env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/ui-c2-hud/check.sh after

Only local raw evidence is retained next to the hashes. Compare the paired JSON before inspecting the PNG. Regenerated screenshots may vary with the browser or frame timing. For the additional joint run in a disposable copy, copy the snapshot raw/woodland-surfaces.css to web/src/home-field/, prepend its relative import to woodland-type.css and run the second command with VISUAL_ONLY=1 after env -i. Save this separate after output as joint. The joint snapshot is external to this patch and its hash is recorded.

At large root sizes on narrow screens prioritize the name over the portrait. The menu may switch to two columns. Large cases replace the displayed strings in the browser only and simulate Telegram content insets. They do not prove real device behavior. Keyboard focus stays visible when returning from a keyboard action. Inspect the first touch separately.

## Test reruns

The initial suite reported 676/678 in raw/unit-initial.log. Both failures were shop item eligibility assertions at tests/game/round-resolution.test.js lines 942 and 972. A clean full rerun using the same env and a fresh SQLite file passed 678/678 (raw/unit.log). In a separate baseline check with 7e78cc9 UI restored, five runs of node --test --test-name-pattern='solo run shop includes character item|character item appears in all three solo' tests/game/round-resolution.test.js passed both assertions (raw/base1.log through base5.log). Cause unconfirmed. No gameplay change. Browser tests ran in a separate copy with the same Playwright selection and ports as check.sh and an isolated SQLite file.
