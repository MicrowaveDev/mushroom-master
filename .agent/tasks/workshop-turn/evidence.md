# Workshop rotation · #29
Chromium self-check on isolated SQLite, game base 11ecb96a, [core aaa0075](https://github.com/MicrowaveDev/backpack-game-core/pull/41). No native Telegram or independent review. [Hashes](evidence.json) and [capture manifest](manifest.json).

## Requirement 2-H
The old code checked only anchor changes and evacuated all items when a turn accompanied a move. Membership now comes from the original rotated cells. The server and preview independently apply the same clockwise quarter turns to each contained rectangle. A seam goes to Stock once, unchanged.

| Input | Observation | Evidence |
| --- | --- | --- |
| Touch 375×667 | Fully loaded hook at (3,1) cannot turn there. Escape and an invalid target produced no writes. Moving to (0,4) saved once. After reload the green pauldron is 2×1 and both single items have turned. | [original-375](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/5555bd2e9ebc07e2d08e-350cc9b62333858346a0-0-0/original-375.png) → [turned-375](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/5555bd2e9ebc07e2d08e-350cc9b62333858346a0-0-0/turned-375.png) |
| Mouse 1280×800 | The spanning wrap alone entered Stock. The two single items turned with the hook, persisted and retained their IDs. | [original-1280](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/5555bd2e9ebc07e2d08e-bd31d4dee97a62a90ff6-0-0/original-1280.png) → [turned-1280](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/5555bd2e9ebc07e2d08e-bd31d4dee97a62a90ff6-0-0/turned-1280.png) |
| Touch 375×667 | Four Amber turns checked both the persisted rectangle and the bitmap angle each time. Reload restored the starting snapshot. | [in-place-375](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/5555bd2e9ebc07e2d08e-8f4d6ca092643da02605-0-0/in-place-375.png) |
| Inventory review | All 14 generated inventories contained their pieces within the current unified 6×6 boards. | [inventory](../../../.agent/cache/runs/f512659524624b1caafe56127906ab58/raw/529e1edb0a98355f8bf6-7ed87431eea0582ebe17-0-0/inventory.png) |

## Verification
Core npm test passed 578 tests. Mushroom npm run game:test passed 855. npm run game:core:check passed. Focused Chromium passed 31 tests with retries disabled, including Auto, drag, keyboard and manual placement. Full browser suite not run. The first combined run observed concurrent home-field-pipeline fixture writes. The separate regression run started after unit tests ended. Its inventory screenshot caught a fading splash. The final four-test run waits for splash removal and repeats all rotation checks and inventory review.

```sh
WORKSHOP_OUTPUT=.agent/tasks/workshop-turn/raw npx playwright test --config=tests/game/playwright.config.js tests/game/{workshop-hook,workshop-auto}.spec.js --grep 'loaded bag rotation|inventory review' --retries=0
```
