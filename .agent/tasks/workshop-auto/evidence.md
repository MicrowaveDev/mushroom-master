# Workshop Auto verification

At purchase or after choosing Move, a player who misses the board target needs to place the same owned item without buying it again or moving neighbours.

Mushroom base 551a3ae4 with plan 29572d0c, core 69e4d48 (includes ecb341b). Local Chromium via Puppeteer, Node 22.21.1, real Express server and isolated tmp/playwright-e2e-19337.sqlite. No live data. The test shop supplies mycelium_wrap. Two identical horizontal neighbours and both starters fill the left 2×3 of the starter bag. The test observes browser requests separately from API setup.

## Functional checks

- AC1. The preview covers (2,0) and (2,1). Cancel leaves a horizontal owned item at (-1,-1). Move and tap commit the anchor. Footer Auto also writes a single 1×2 item with rotation 1. Reload verifies the same ID and unchanged neighbours. See raw/browser.txt.
- AC2. Current orientation before earlier rotated fit, unique mask rotations, locks and no-op are covered by core tests in raw/core.txt. With the middle of the last column blocked, no placement request is sent. See raw/browser.txt.
- AC3. Touch and mouse hit the footer through the open menu. Separate paths exercise a rejected stock drag, Move, explicit rotation and keyboard context Auto. See raw/browser.txt.
- AC4. One deliberately aborted save rolls back. The next request waits while a second tap hits the disabled button. Real concurrent sale and placement cause HTTP 409, clear selection and send no automatic retry. See raw/browser.txt.
- AC5. The 4×1 active bag draft regression failed before the stock-only rotation restriction (raw/draft-red.txt). The draft now survives without writes or evacuation. Core tests include movement, locked bags, direct purchases, outside cancellation and busy states. See raw/core.txt and raw/browser.txt for sale and cancellation.
- AC6. Local checks below cover A3. The coordinator owns the combined consumer gate and broad suites.

## Visual checks

The Russian Workshop shows the HUD, grid, Stock, Recipes and battle action above the fold. Auto remains beside Back to shop when the rejection menu opens. Desktop keeps the shop on the right. The phone replaces offers with placement details. The saved vertical item returns after reload. The rejection reason appears both in the menu and above the grid. No theme or unrelated layout changes.

- Compare raw/suggest-320.png, raw/retry-320.png and raw/placed-320.png at 320×568, and the same three files with suffixes 375 (375×667) and 1280 (1280×800). The no-space state is raw/full.png. Each PNG includes a separate JSON diagnostics file.
- raw/inventory.png shows all 12 backend-seeded fighter cards. The current path router uses /inventory-review. The old query form opens Home or character selection. Each board has 36 cells per 2-F and FighterCard's current constants, superseding the legacy 3×2 example in AGENTS.md. All pieces fit in their boards. See raw/browser.txt.
- Chromium touch emulation covers the phone sizes. Native Telegram WebViews and physical devices were not tested.

## Reproduction

Run in Mushroom with the matching core checkout. The first Playwright command regenerates the visual proof above. The second runs the existing motion checks. Output directories, build and SQLite storage are port-isolated.

```sh
(cd vendor/backpack-game-core && npm test && npm pack --dry-run)
export PLAYWRIGHT_TEST_BACKEND_PORT=19337 PLAYWRIGHT_TEST_FRONTEND_PORT=19437
export WORKSHOP_OUTPUT="$PWD/.agent/tasks/workshop-auto/raw"
node_modules/.bin/playwright test --config=tests/game/playwright.config.js --output=tmp/auto-results --retries=0 --reporter=list tests/game/workshop-auto.spec.js tests/game/home-field-workshop.spec.js -g 'workshop-auto.spec|B1 buy|H9 touch sale|H9 tutorial buy|H9 overflow|expanded shop ignores'
node_modules/.bin/playwright test --config=tests/game/playwright.config.js --output=tmp/auto-results --retries=0 --reporter=list tests/game/workshop-motion.spec.js
```

## Initial failures

Before the CSS change, visibility:hidden hid the footer on all three sizes. Initial inventory checks used the obsolete query URL, then counted nested article elements twice. The final check uses the current route and direct children. The shell lacked npm until the local Node 22 installation was selected.

## Integrated verification

Core 69e4d48 was checked in both consumers, Mushroom 551a3ae4 with this patch and Meat d875674 in an isolated worktree using local character assets. The consumer script was run in stages. See raw/consumer-checks.txt for the observed results.

- Core package dry run and 548 tests passed. An independent enumerator compared all 512 occupancy patterns in a 3×3 starter bag for 2×1, 3×1, 2×2 and 3×2 items at four starting angles. All 8,192 matched, with 600 rotation-only and 4,928 impossible cases.
- Final workshop rerun after metadata changes passed 17/17 with zero retries. The separate motion run covered six sizes. The screenshot and support admin suites passed 3/3 each. Mushroom production build passed.
- Meat passed 129 unit and 16 browser tests, server and local configuration checks and production build. No changes were published to Meat.
- AC6 remains qualified by the baseline Node CSS import failure. See problems.md. The temporary Node loader was used only for diagnosis. Browser tests and final production build ran without it.

## Recipes hover regression

On Chromium at 1280×800 the new test purchases a 2×1 stock item, opens Recipes with Enter and checks that the pointer is over the open dialog above board cell (4,3). On core 2614094, the suggested cell (2,0) lost preview-valid while the dialog was open. At 819de4c both suggested cells and the selected ID survived hover and Escape without a write. Auto then issued one placement save. Reload verified the vertical 1×2 item at (2,0) and unchanged neighbours.

Run the Playwright command above with the filter 'hovering inside Recipes' for the isolated case. The combined run and package checks are summarized in raw/modal-checks.txt. Earlier AC6 CSS limitations still apply to the default unit command.
