# Source of truth

- Report “пропадает кнопка auto когда пользователь пытается разместить самостоятельно и кнопка авто не срабатывает когда предмет нужно перевернуть”.
- Follow-up “давай создадим план, проревьюем саб агенту и передадим новой сессии и проследим за выполнением”.
- Success means a player can recover from a failed manual attempt with Auto, including when rotation is the only fit. The item must remain owned exactly once. No unrelated rearrangement.
- Baseline Mushroom 551a3ae4 with core f0592df. Local controller probe on 3×3 starter bag with left 2×3 occupied and 2×1 in stock returned no_space. Manual rotate and reselect succeeded at (2,0). Rejected drop cleared selection. Invalid tap opened menu, subsequent footer pointerdown cancelled before click. 61 existing interaction tests passed. No live run used.
- Assumptions for unspecified UX follow below. No open decision blocks work. Exclude economy, unrelated layout, deployment, live state changes, Meat publication and PR merges.

## Ordered work and acceptance

A0 Coordinator owns this plan, review, issues, verification and publication. Independent reviewer checks assumptions before coding and combined diff before acceptance. A1–A3 belong to one implementation session on codex/workshop-auto. Return notes for the coordinator. Only setup and read-only review may overlap writes.

A1 Shared core from Mushroom's exact pin. Add failing tests then one pure deterministic placement search for preview and both Auto actions. Prefer the current orientation across the whole board, then unique clockwise footprints in row-major order per orientation, including asymmetric bag masks. Use canonical dimensions, rotation, coverage and locks. Preserve instance IDs and other rows. No intermediate writes. Test current fit, rotated-only, duplicates, true no-space, locked bags, edge masks, already placed items and no-op. No new automatic displacement.

A2 Shared interaction then Mushroom adapter and workshop. Keep Auto reachable for purchased items and explicit Move from stock. Retain the same owned stock selection after rejected board drop, invalid tap, manual rotation and failed save while the row still exists. Do not let menu dismissal consume footer actions. End cleanly on success, explicit cancel, sale or change of item. Preserve existing outside cancellation, active bag movement, direct shop drag, busy protection and server conflict recovery. No stale preview or false no-space in tutorial or header. Pointer, touch and keyboard must agree.

A3 Verify the real purchase → invalid attempt → Auto → reload path on desktop and phone with Playwright, including actual request count, orientation, coordinates and unchanged neighbours. Check true no-space, no write, recovery, cancellation and repeated action. Use hub UI guide and local proof rules, fresh screenshots and inventory review. Run core checks and Mushroom build, game tests and relevant browser tests. Coordinator runs hub consumer gates on same core in isolated Meat d875674. Report any gaps.

A4 Coordinator reviews evidence, requests corrections, pushes core before Mushroom gitlink and opens dependent PRs. Keep unrelated branches untouched. No hub pointer until merged. Record results here.

## Execution log

- A0 planned. Mushroom core pin is ahead of main c605508. Stack on existing dependency to avoid rollback and unrelated PR changes.
- A0 review incorporated. Tracking MicrowaveDev/backpack-game-core#28 and MicrowaveDev/mushroom-master#15. Both issues validated. Working directories under /private/tmp/mb-auto.PBHWkD, original checkout left intact.

## Frozen acceptance after review

Use docs/game-requirements.md (2-A, 2-G/H/I/K as applicable). Record evidence by ID under .agent/tasks/workshop-auto/.

- AC1 On the baseline board show a vertical 1×2 suggestion at (2,0). Auto or tapping the suggested anchor commits that orientation in one save. Cancelling a suggestion leaves stock unchanged. Explicit rotation takes precedence over suggestions.
- AC2 Current fit wins over earlier rotated fit. Both Auto controls use the same search. True no-space retains selection, reports accurately and writes nothing. Unique bag masks and manual rotation recovery are extensions to the initial report.
- AC3 After an invalid tap with menu open, actual pointerdown and click on footer Auto work. Separately test rejected drag onto board then Auto with same row ID, no earlier write. Test explicit Move from stock, manual rotation and context Auto. Verify footer reachability at 320×568, 375×667 and desktop.
- AC4 After rollback allow retry only for the same stock row. On 409 with missing or placed row end selection without substituting a duplicate or auto-retrying. Delayed double action saves once. No extra purchase. Verify persistence after reload.
- AC5 No displacement for stock placement. Preserve existing active bag evacuation rule 2-H, lock, shop drag and cancellation contracts. Test busy, success and exits.
- AC6 Fresh A3 evidence plus isolated consumer checks. Document environment limitations and failed checks separately.
- A1–A3 session 01a2be6f-b847-71c0-bf63-4118768435b0 dispatched on plan 29572d0c. Coordinator runs the combined build, game tests, screens and Meat checks. Implementation owns focused tests.
- A1–A2 completed. Core ecb341b added search and retry. Independent review caught active bag fallback silently moving contents on a 4×1 board. Reproduced it, restricted fallback to stock in 69e4d48, and verified unchanged rows on refusal. Core PR #29 targets Mushroom's existing dependency branch.
- A2–A3 completed in c97e7ed8. Browser reproduction also found a CSS rule hiding the placement footer during menu display. Removed that rule. Added descriptive screenshot metadata during integration and repeated the focused run.
- A4 verified AC1–5. See evidence.md and problems.md for AC6. Both builds, both browser suites selected by the consumer script and the isolated Meat checks passed. Standard Mushroom unit invocation retains a baseline CSS import failure. No deployment, merge or update of Meat or hub pointers.
- Follow-up for core #26 and #30. With Recipes open over a selected stock item, pointer movement must preserve the proposed cells. Implemented in acc46ce and carried into 819de4c with Auto. AC1 and AC3 now cover closing the book and accepting the same rotated suggestion. See evidence.md.
