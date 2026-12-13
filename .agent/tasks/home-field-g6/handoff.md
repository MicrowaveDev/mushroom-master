# G6 → G7 · #11
Base 8bc0655a0f1fd9e0acd890c6460e92852b5eab73 plus raw/product.sha256. No runtime edits. In a disposable checkout run npm run game:start, authenticate locally with Thalla selected and open /home?field=1. Use a fresh browser profile with touch emulation enabled before navigation. The presentation still is raw/audit/390-idle.png, with its adjacent JSON. For G6 only, reproduce via bash .agent/tasks/home-field-g6/check.sh in a separate checkout with previous local proofs present and an empty G6 raw directory. Scripts use APFS cloning, installed dependencies, free ports 3397/4174 and a fresh SQLite DB. Do not run field specs directly in the shared tree. Earlier specs still write to historical folder names.

## Interaction observations
- Compare audit/{390,1440}-{prompt,idle,step,2s,3s,4s,5s}.png. The arrival glow briefly softens Thalla while the instruction is already crisp. By the one-second frame both are clear. Keep the clock anchored to the prompt, including this interval. Input during arrival remains live (effects suite). Automated tap/arrow scheduled at +1.5 s. These frames sample the interval and do not estimate human reaction time.
- Closing a drawer restores focus to its button. Arrow movement is intentionally suppressed there, even when the grass hint mentions arrows. Tab back to a gate or touch grass. Test discoverability with novices before changing keyboard isolation. On short landscape the hint sits left and can cover decorative foliage, clear of the controls. Both nine-digit balances fit. No reproducible interaction failure requiring a runtime correction. Separate protocol in novices.md.
- Field first visit starts with an existing selection. Initial roster onboarding has a distinct automatic run. Keep that out of the novice task. Previous saves on the same origin can skip the cue via mushroom-field-walked:<player.id>. Language is origin-local via mushroomPreferredLang and synced to settings. Audit exercises reload on the same origin.

## Measurement contract for G7 only
Copy and retarget F recheck harnesses, roots and nested output paths before running anything. Preserve prior evidence. Build a fresh closed digest and compare source, bundle hashes and measured deltas to F. Do not require old A1 JS/CSS hashes or hardcode F's 118 tests, 673 units or 691 files. Inventory the current suites first, reconcile skips, and retain separate opt-in candidate and camera runs. Verify field asset parity across builds and no field import on ordinary production. Keep pilot and production validation distinct.

In probe.mjs replace the old fixed camera and y=810 in all phases. Import map from app/shared/home-field/home-field-map.json and fieldCamera from web/src/home-field/camera.js. Recompute after each mount, layout or orientation change. Use CSS pixels.
```js
const box = await canvas.boundingBox()
const slot = await id('field-play').boundingBox()
const view = fieldCamera(box.width, box.height, {
  x: slot.x - box.x, y: slot.y - box.y, width: slot.width, height: slot.height
}, map)
const leaf = map.layers.find(l => l.id === 'objects').objects.find(o => o.id === 'sprout_spawn')
const p = view.project({ x: leaf.x - 10, y: leaf.y - 4 })
const input = mobile ? page.touchscreen : page.mouse
if (mobile) await input.tap(box.x + p.x, box.y + p.y)
else await input.click(box.x + p.x, box.y + p.y)
```
Reverse near the sprout center toward (900, leaf.y - 4), as in home-field-effects.spec.js. Confirm actual overlap on frames. Repeat projection for each budget destination and check visible displacement. Keep navigation logical. Do not rely on test-only fieldGame in closed dist. Set hasTouch and isMobile before page creation on 390. Keep arrival and learned visits separate. Measure 30 seconds with 30 commands, rendered timestamps, FPS, p50/p95/max, hidden pause and resume. Check both reduced preferences individually with frame hashes before, after and 900 ms later.

In probe.mjs Journey use getByRole('dialog') for visible modal and wait for it to disappear after Escape. Two .field-dialog nodes exist. In probe.mjs, long.mjs and dev.mjs activate field-menu before home-field-classic. Wait for home-screen and sample disposal before home-field-reopen. Use field-action with #field-command and #field-daily. Keep one solo start, one prep ID, abandonment, two final bootstrap calls before 14 unique field paths and no repeat engine chunk on returns. Check cold/warm, network profiles, recovery, forced fallback and Canvas. Sample 10 returns and extended 50 as in F. Check Game instances, canvas, listener ownership, heap, WebGLTexture and ArrayBuffer through disposal. Account for the 896² clearing surface replacing 256² (about 3.06 MiB extra raw RGBA per surface). Verify resize and disposal empirically.

No G7 results here. Physical Telegram iOS/Android, human study, #12 and daily-limit decision remain separate. Keep public flag off.
