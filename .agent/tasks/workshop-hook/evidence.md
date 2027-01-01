# Workshop bag moves · #28
Self-check in Chromium, isolated test SQLite. Base 63e7ad22, core 1aa464a ([PR 40](https://github.com/MicrowaveDev/backpack-game-core/pull/40)). Source hashes and local capture paths in [evidence.json](evidence.json). No independent review, native Telegram or comprehension study.

## Before and after
On the original branch, selection and the move itself succeeded. The client and server each sent all intersecting items to Stock. On reload both single items had coordinates (-1,-1). The paired synthetic 375×667 views at scroll zero use the same bag and item geometry. The shop offers vary. The shop heading moved up about 144 px, bringing two rows into view.

| State | Before | First fix |
| --- | --- | --- |
| Two on hook | [two-375](../../../.agent/cache/runs/0e1ce772867a4887942ba6ff126903a7/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/two-375.png) | [two-375](../../../.agent/cache/runs/d747a5dce80c4679bc076c76b6ee2542/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/two-375.png) |
| Reload | [moved-375](../../../.agent/cache/runs/0e1ce772867a4887942ba6ff126903a7/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/moved-375.png) | [moved-375](../../../.agent/cache/runs/d747a5dce80c4679bc076c76b6ee2542/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/moved-375.png) |

## Final checks
The final fixture uses the owner's pictured artifacts and fixed shop. Follow [2-H](../../../docs/game-requirements.md) and [Workshop flow](../../../docs/user-flows.md). Each linked image is in a pinned local run. The manifests record the original command and file checksums.

- [full-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/full-375.png) → [item-320](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-f091fa5cd0e6427d105d-0-0/item-320.png) → [bag-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/bag-375.png). Item first, then its supporting bag. Keyboard arrows and Enter reach the action. The initially clipped Sell row now fits at 320×568.
- [two-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/two-375.png) → [choose-320](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-f091fa5cd0e6427d105d-0-0/choose-320.png) → [moved-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/moved-375.png) and [moved-1280](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-f5d62b69ef37de16e08e-0-0/moved-1280.png). Touch at 320×568 and 375×667, mouse at 1280×800. Rotated hook (3,1) to (4,3), same two IDs and offsets after reload. Free cells keep the watermark, occupied cells soften it under the piece. Board, Stock and battle button remain separate.
- [invalid-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-3df98523338cc935112b-0-0/invalid-375.png). Rejection appears once in the menu. Occupied target, out-of-bounds and Escape caused no writes. One save per valid move.
- [seam-375](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/5555bd2e9ebc07e2d08e-a110818cb9b4874c79fd-0-0/seam-375.png). Both bags accessible. Only the spanning wrap goes to Stock. Auto returns the other two on the hook. An earlier capture caught the splash, so this check now waits for its removal.
- [inventory](../../../.agent/cache/runs/ed6bccfe2d7144618eba0ccd366f2a03/raw/529e1edb0a98355f8bf6-7ed87431eea0582ebe17-0-0/inventory.png). Two generated boards per fighter, 14 total, pieces inside all bounds. Current unified review uses 36 cells per board as tested in workshop-auto.spec.js. The older 3×2 guidance does not describe this surface.

## Verification
Core npm test 575 passed. Mushroom npm run game:test 855 passed. npm run game:core:check passed. Focused Chromium 28 passed with retries disabled, including drag, manual placement, Auto, failure recovery and stale revisions. Full browser suite not run. No deployment.

```sh
WORKSHOP_OUTPUT=.agent/tasks/workshop-hook/raw npx playwright test --config=tests/game/playwright.config.js tests/game/{workshop-hook,workshop-auto,solo-run,coverage-gaps,home-field-workshop}.spec.js --grep 'loaded hook|a seam goes|inventory review|rejected tap|2-I|bag activation|items, bags|unified grid packs|tetromino-bag|backpack controls|cannot sell a bag|H9 rejected and accepted|2-H/K' --retries=0
```
