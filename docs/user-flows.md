# User Flows

Для новых прогонов действует [регламент хранения доказательств](evidence-retention-plan.md#operating-procedure).
Старые пути raw обозначают имена кадров. Ищите новые пары в
`.agent/cache/runs/<id>/raw/` по manifest.json. Закрепляйте эталоны и открытые регрессии.
История решений не заменяет независимую проверку текущих файлов и повтор после исправлений.

**Type:** Authoritative screen-flow spec for E2E test coverage.
**Scope:** What the user sees, does, and expects at each step. Every flow
is a testable sequence: if a step's assertions fail, it's a bug.

Each step has:
- **Screen** — the `state.screen` value and the Vue component rendering it
- **Above the fold (mobile)** — elements visible on mobile (~375×667) without scrolling. This is the primary viewport (Telegram Mini App). If a critical action or info is missing above the fold, the user can't proceed without discovering they need to scroll.
- **Desktop note** — added only when the desktop viewport (~1280×800) shows a meaningfully different fold. Omitted when desktop sees the same or strictly more content.
- **Sees** — all visible elements an E2E test must assert exist (including below fold)
- **Action** — what the user does (click, drag, type)
- **Expected** — assertions after the action, before the next step

E2E tests must capture screenshots at the **mobile viewport** for each major screen (primary Telegram Mini App form factor):
- `page.setViewportSize({ width: 375, height: 667 })`

**Desktop checks (selected screens only):** The following screens have meaningfully different layouts on desktop (~1280×800) and must also be verified at that viewport. For each, the specific thing to assert is listed — do not just screenshot, assert it:

| Screen | What to verify on desktop |
|---|---|
| `home` | One full-width Home with Menu and Heroes in reach. Check both gates when walking is available and the same Arena action when the scene cannot load. |
| `home-field-preview` | Tile grid has 28 cells; Arena, Journey, and chibi are inside the stage and inside the mobile safe frame on mobile |
| `prep` | Cohesive two-column workspace: backpack+inventory column and shop column are side-by-side with aligned column top edges; HUD is above both columns; Ready button visible without scroll |
| `characters` | On first selection compare the preview with the seven thumbnails and reach Back and Start run without horizontal scrolling. |
| `auth` | Telegram, configured Google, language toggle and any disclosure fit without scroll |

All other screens: mobile-only is sufficient — desktop shows the same content, just wider.

**Images must load:** Before saving any screenshot, assert that all `<img>` elements on the screen have resolved successfully. A broken-image placeholder (`naturalWidth === 0`) is a failing assertion — it means an asset failed to load:

```js
const broken = await page.locator('img').evaluateAll(imgs => imgs.filter(i => i.naturalWidth === 0).length);
expect(broken).toBe(0);
```

This applies to every screen that renders portraits, item icons, or avatars.

**Capture helper + sidecar manifest (agent-reviewable):** Tests must save screenshots via `captureScreenshot(page, dir, name)` from [tests/game/screenshot-capture.js](../tests/game/screenshot-capture.js). Do not call `page.screenshot()` directly. The helper does three things that matter when an agent reviews the output later:

1. **Broken images are outlined in red** before the snapshot is taken (`3px solid #ff0040` + translucent red fill). Missing portraits become visually obvious even in thumbnail previews — review should never depend on an agent squinting at a placeholder icon.
2. **A JSON sidecar** (`<name>.json`) is written next to every `.png`, listing `viewport`, document metrics (`scrollWidth`, `clientWidth`, `scrollY`), visible `headings`, `overflowX`, raw backend-like status tokens, and the full `brokenImages` array. Agents reviewing the output should open the `.json` first — it's the authoritative answer for "did this screen render correctly", not the pixels.
3. The helper never throws. Tests that want a hard failure still call `assertImagesLoaded(page)` (also exported from `screenshot-capture.js`) alongside the capture, so the image and sidecar are always on disk even when a downstream assertion trips.

When asked to review screenshots from E2E tests, inspect every matching sidecar JSON before judging the PNGs. Any non-empty `brokenImages` array, `overflowX: true`, unexpected non-zero `document.scrollY` on a newly entered screen, or raw backend status token visible in a localized UI is a bug to report and fix, even if the screenshot test command exited successfully.

Screenshot paths below are relative to `.agent/tasks/telegram-autobattler-v1/raw/`.
Steps marked `(not yet captured)` need e2e coverage added.

Requirement IDs (e.g. `[Req 1-A]`) link to [game-requirements.md](./game-requirements.md).

The flows below describe the single client interface. Earlier captures document their original revisions. Browser checks do not establish device acceptance or a public release.

---

## Flow A: First Launch (New Player)

```
[Req 3-A, 12-D, 15-L] Open / with no query flags. Until bootstrap verifies
the session, keep private progress hidden and do not initialize Phaser.
Use the same direct fighter selection with or without a canvas.
E2E: home-field-entry.spec.js, session-recovery.spec.js
Step 1: Auth Screen
  Screen: auth → AuthScreen.js
  Screenshot: screenshots/01-auth-gate.png, screenshots/01-auth-gate-desktop.png
  E2E: screenshots.spec.js — auth gate screenshot + `assertImagesLoaded`
  E2E: auth-scenes.spec.js and coverage-gaps.spec.js
  Screenshots: .agent/tasks/auth-ui/raw/{a,c}-{320,375,390,430,1280,1440}.png
  Above the fold (mobile):
    - Illustrated wordmark switches between Мицелиум and Mycelium with RU / EN at top right, Telegram at the bottom.
    - The two illustrations alternate on new visits, starting with A.
      The campfire sparks, lantern and spores follow the moving camp art.
      In the valley the village lights and gate pulse with passing spores.
      The wordmark and controls fade in once. After sign-in the first
      location fades in. Reduced motion keeps the scene and controls still.
      Language changes, Telegram code and cancellation preserve the scene.
      When storage is denied, keep the current visit usable in memory.
    - Telegram code replaces the sign-in controls. Cancel, Escape, browser Back
      or Telegram Back restores sign-in. A failed login allows another attempt.
  Sees:
    - Telegram first, then the official dark Google button in a gold frame matching Telegram’s width, height and corner radius when configured in a regular browser
    - Google login hidden inside Telegram and when disabled
    - Only in development, “Другие способы входа” / “Other ways to sign in”
      expands the browser and local session buttons below the providers.
      Closing it leaves the title, scene and language intact.
  Screenshots: .agent/tasks/auth-ui/raw/google-390.png and google-390-open.png
    (simulated Google button with development options closed and open)
  Action: Click login button
  Google browser journey:
    - Google Identity Services redirects to the configured callback.
    - Valid token and CSRF create a session and return to the game.
    - The gold mushroom and mycelium splash appears on callback and initial page load before Vue starts. It yields to the meadow or destination without a minimum wait. Reduced motion keeps the illustration still.
    - Failed sign-in or blocked storage shows a localized explanation and a return link.
    - New players go straight to fighter selection; returning players keep their progress.
    - Provider-load failure shows a localized error and leaves Telegram available.
  E2E: google-auth.spec.js (external GIS stub; real session/bootstrap handoff)
  Google screenshots: .agent/tasks/google-auth/raw/screenshots/google-auth-mobile.png,
    .agent/tasks/google-auth/raw/screenshots/google-auth-desktop.png (repo-relative;
    GIS button is stubbed, external Google rendering needs live verification)

Step 2: Character Select
  Screen: characters → FirstPick.js → FieldSquad.js on first selection
  E2E: first-pick.spec.js, home-field-entry.spec.js, coverage-gaps.spec.js (first-pick-mobile and first-pick-desktop)
  A verified new session opens selection directly. Legacy /onboarding links
  resolve to selection or the returning player's normal destination.
  While waiting, show the clearing. Only a fresh profile can reveal the
  current fighter or Thalla when unselected. Skip any remaining animation
  when ready. Respect both motion preferences. Retry or log out on failure.
  [Req 3-F] Tap a portrait or use arrow keys in the centered 3+4 grid to preview
  the chibi, name and combat trait without saving. Tab to Stats and skills
  for role, base stats and both skills. Escape returns focus to the opener.
  Either Start run button confirms the same preview.
  Confirm Start run once. [Req 3-A] The first selection seeds two starter
  items and starts a solo run in the Workshop (Flow B Step 2).
  An empty or unavailable roster offers retry. Do not start a run from a
  failed save or an unconfirmed preview.
  If the fighter was saved but the start failed, show the saved fighter
  and Retry start. A lost reply triggers a server check. Resume an existing
  run or offer Check run while the result is unknown. Never repeat the save.
  Returning players open Heroes from the Home portrait. Selecting another
  fighter preserves the previous fighter's progress and stays on Home.
  Back from a direct roster link returns a player with a selection to Home.
  A later switch never automatically starts a run.
```

---

## Flow B: Solo Game Run (Main Loop)

```
Current Home and Workshop
  [Req 15-B/C/E/K/L/M] Home → Arena gate or shortcut → road → Enter Arena / Continue run → Workshop.
  No run request before confirmation. With no selection, pick a hero first. Open Heroes from
  the portrait and Wallet from either balance. Back closes the top dialog before leaving the road.
  Return via Workshop menu → Back to meadow. The same run ID must resume after confirmation.
  Check home-field-road.spec.js on both static and interactive Home.
  Use authenticated /home without query flags. See Step 1 and Step 1a
  for the two rendering states of the same Home. The development studies
  below use isolated fixtures. Test normal entry, a lost start response,
  navigation and tutorial recovery in home-field-entry, home-field-start-recovery,
  home-field-navigation and home-field-tutorial-pilot Playwright specs.

Playable Home · Forest Edge paths (FIELD-3, local home-field-test)
  [Req 15-B/B2/B3/B4/C/D/F/G/H/I/J/K] Open /home with Thalla C and yard A.
  Above the fold (mobile) — the dim Journey sign and arch sit behind the grove
  on the left. Arena is lower on the right. Keep both signs, the hero, the walking
  cue, Menu, Notifications, fighter, balances, Decorate and the battle action visible.
  Desktop note — both signs stay over their arches. The eastern path bends toward
  the starting lantern position. The plot remains editable after a rotation.
  Switch RU/EN and rotate. Tap Journey on its sign and arch. Dismiss Soon and tap
  again without walking away. Tap the house, visit Journal, then open and close
  Decorate. Walk back to the fork. The four placements and the hero's position survive
  opening and closing the panels. The first movement dismisses the cue.
  Start on the Arena sign and resume through the arch. Prior starts never lock the entrance. Only one start request is sent.
  Run npm run game:home-field:preview -- --scope=forest-edge --check
  Screenshots and manifest live in .agent/cache/runs/<id>/raw/forest-edge/

Playable Home · Forest Edge (BASE-8B, isolated home-field-test)
  [Req 15-B2/B3/B4/B6/G/H] Enter Home with Thalla and one mycelium. See both gates, the original
  starting position, the way into the forest, Decorate and the quick Arena action.
  Take the eastern path and head south. Rotate at the southeastern corner and tap the last plot cell.
  Check the same hero scale, return through the garden and use Journey and Arena.
  When editing, drag the plot to reach the far corner. Place the lantern, reopen, choose Move,
  use the arrows to reach the other end of the bottom row and cancel. Check the original placement.
  From Move, Shift+Tab returns to the cell. Arrow through the fork without moving the selected item.
  Confirm the doorway stays clear. Check that Place is unavailable when the entrance would be blocked.
  On an old save verify the same possessions on the northern wing. Disable and re-enable the pilot.
  The original field still offers Arena when the plot is unavailable. Check revision and balance on return.
  Reproduce from the game root with bash .agent/tasks/base-8b/repeat.sh
  Current evidence and scope in .agent/tasks/base-8b/evidence.md

Playable Home · Velvet Moss (BASE-12, isolated home-field-test)
  [Req 15-B2/B3/B4/B6/B7] With one mycelium, the ordinary stock still contains only Lantern
  and House. Use the local SQLite yard fixture with test ownership of Bench and Moss.
  No offer is on sale. Reopen House (8,3), Lantern (6,4) and Bench (10,5), zero-based.
  Walk southeast and choose Decorate. Preview a bench move and cancel. Choose Moss.
  Tap the occupied bench cell and check Place is disabled. Pick (9,6), cancel and verify
  the bench still blocks its original cell. Repeat and confirm. Check the four cards,
  reload, tap the moss and walk across it. Visit the house and close Journal with Back.
  Check the same placements, balance and one saved edit. Repeat with reduced motion.
  On the north edge, stand at (8,0) between House (6,0) and Lantern (9,0).
  Preview Bench (8,1). The exit warning disables Place. Leave the side open or cancel.
  If another tab closes the gap, reconcile the stale edit and return to spawn without entering a gate.
  Run bash .agent/tasks/base-12/run.sh with the verified local PNGs. See .agent/tasks/base-12/evidence.md.

Playable Home · local Glade simulation (BASE-10, isolated home-field-test)
  [Req 15-B7/B3/M] Enter Menu → Shop → Glade with Thalla, one mycelium and a furnished plot.
  See Oyster Bench, the simulation label, test price and current balance. Preview on the plot.
  Check occupied cells, arrows, Enter, Tab and Back. Cancel leaves stock, XP, layout and spores unchanged.
  With four spores see that one more is needed. Preview remains available and Buy is disabled.
  With five or eight, buy once. Check zero or three in the shop and Home wallet without a bootstrap refresh.
  Keep in stock or Back removes the preview without saving a position. Place alone confirms the cell.
  Lose the purchase response and the first check. Leave with Back. Arena remains reachable.
  Return through Shop → Glade → Review purchase, even after switching languages. Check purchase
  reads the plot without another charge. A slow check can be dismissed. Check again on return.
  Returning to the plot in the same session preserves the pending check.
  Only after confirmed absence can the player explicitly buy again at the displayed price if affordable.
  Ignore late responses from the previous session. If another tab takes the cell or places the bench,
  show the current plot and the bench in stock or at its confirmed location. Never move it automatically.
  Reload and walk to the plot. Open the owned item through Glade to move or store it.
  Two small items can occupy opposite ends. Choose four free squares with a clear door for the house.
  Test with local art and isolated SQLite via bash .agent/tasks/base-9/store.sh
  Recovery checks and screenshots in .agent/tasks/base-10/evidence.md

Playable Home · return to a furnished plot (BASE-6, isolated home-field-test)
  [Req 15-B6/C/D/F/K] Earn the unlock as Thalla, place the lantern on the left and the house on the right.
  Reload and choose Decorate. Tap the house, try moving it onto the lantern, then Back.
  Store the lantern. Move the house left, store it and reload. Both items are available again.
  Place the house on the left and the lantern on the right. Leave the editor.
  With the pilot off or an unsupported map, check both portals and Arena on the original field.
  Restore the supported version. Verify the same placements, revision, hero, XP and spores.
  Start under lag, return and continue. Check for one new run in total.
  Test and local artwork instructions in .agent/tasks/base-6/evidence.md

Playable Home · first lantern (BASE-5, isolated home-field-test)
  [Req 15-B5/C/I/J/K/M/N] Start as Thalla with zero mycelium. Walk or enter Arena directly.
  Between rounds, Back to Home shows the credited balances and Continue returns to the same round.
  Delay the balance response until the road opens. Check the credited amount and confirm Continue run to resume round two.
  If Menu is open, keep it open. On close, load the unlocked map and restore focus to Menu.
  Finish a real run and review all rewards. On Home, finish walking guidance first if needed.
  Follow the steady trail or choose Place your first lantern. Pick a cell and confirm.
  Escape or Back cancels the preview. Back again returns focus to Decorate.
  Alternatively skip, or ignore the invitation and enter Arena. Confirm Continue run on the road.
  Check an uncertain skip before retrying. Keep newer placements from another tab.
  Reload after a skip or first placement. The invitation stays gone and Decorate stays available.
  Switch to Kirt and back. Check the shared unlock, selected hero XP and unchanged spores.
  Test: HOME_FIELD_ENABLED=true HOME_BASE_PILOT=1 PLAYWRIGHT_SPEC=home-base-return.spec.js npm run game:test:e2e
  Local art, isolated ports, gallery and recordings: .agent/tasks/base-5/evidence.md

Playable Home · estate artwork and Journal (BASE-4, isolated home-field-test)
  [Req 15-B4] Use the local ART-P/Q files and both server flags as in BASE-3.
  Place the lantern in cell 6 and the house in cell 1 (zero-based order of available cells). Exit and walk right.
  Tap the house, close Journal with Back, then reopen from Menu. Keep position and camera.
  Try the visible window through transparent hair padding, and the head in front of the door.
  Check steady light, quiet pauses, both reduced-motion options and recovery after missing art.
  Test: HOME_FIELD_ENABLED=true HOME_BASE_PILOT=1 HOME_BASE_ART=1 PLAYWRIGHT_SPEC=home-base-art.spec.js npm run game:test:e2e
  Local review and isolated ports: .agent/tasks/base-4/evidence.md
  Screenshots: .agent/tasks/base-8b/raw/art/{348,390,1440}-{editor,plot,journal}.png

Playable Home · estate editor (BASE-9, pilot)
  [Req 15-B3/H/I/J/K/M] With HOME_FIELD_ENABLED=true and HOME_BASE_PILOT=1, open /home
  as Thalla after earning mycelium. Start or resume directly, or choose Decorate.
  Choose Lantern, a cell, then Place. Move a lantern away from the door to fit the House.
  Drag a card or a placed item to preview its footprint. Drop outside or interrupt
  the drag to restore the previous selection. Only Place commits a new position.
  Select an existing item to Move or Store it. Use arrows, Enter and Tab to confirm.
  Back or Escape cancels the draft, then returns to walking. Check the door and both gates.
  Disconnect during save, check the draft and retry only after rereading the plot.
  Reload or change language to verify the last saved placement.
  Test: HOME_FIELD_ENABLED=true HOME_BASE_PILOT=1 PLAYWRIGHT_SPEC=home-base-editor.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/base-9/raw/pilot/{348,375,390,1280,1440}-{home,plot,move}.png
  Local art fixture: bash .agent/tasks/base-9/test.sh
  Screenshots: .agent/tasks/base-9/raw/{348,390,1440}-{inventory,blocked,drag,house,reentry}.png

Playable Home · estate walk (BASE-1, isolated home-field-test only)
  [Req 15-B/H/I/R2] Select Thalla and opt in with window.fieldEstate = true before loading /home?field=1.
  Start between two gates. Walk right along the lit branch, reach the empty yard, rotate
  and tap the path. Check the same hero scale at both ends of a walk, the one-step
  Arena shortcut after ten starts. Return left, dismiss Journey with Back and enter Arena once.
  Without opt-in or an unlocked pilot plot the original clearing and movement limits remain in use.
  Test: PLAYWRIGHT_SPEC=home-field-estate.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/base-8b/raw/estate/{348,390,1440}-{start,edge,yard}.png

Playable Home G6 · interaction audit (disposable checkout only)
  [Req 15-B/J/K] With Thalla selected and no movement history, enter /home?field=1.
  Observe the RU hint, tap the ring at 390 or use arrows at 1440. No automatic start.
  Switch to EN in the menu, reload and verify localized controls without a repeated hint.
  Dismiss Journey, enter Arena, reach prep and go Back to Continue with one solo start.
  Test: PLAYWRIGHT_SPEC=home-field-audit.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-g6/raw/audit/{390,1440}-{prompt,idle,step,2s,3s,4s,5s,reload,return}.png

Playable Home G5 · forest clearing
  [Req 15-B/H/I/R2] In a disposable checkout, enter authenticated /home?field=1.
  Follow the two worn paths from sunlit grass toward the gates. Rotate and check
  the paths stay under the approaches. Walk across the clearing with touch or mouse.
  Test: PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-g5/raw/screenshots/{390,1440}.png
  Movement: .agent/tasks/home-field-g5/raw/first/{mobile,desktop}-{en,step,end}.png

Playable Home G4 · first movement
  [Req 15-B/I/J] On /home?field=1 with a selected hero and no local movement history,
  tap the grass or click it or use arrow keys. The ring is static under reduced motion.
  A blocked key keeps guidance. Moving clears it across return visits for this player.
  Test: PLAYWRIGHT_SPEC=home-field-first.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-g4/raw/first/{mobile,desktop}-{ru,en,step,end}.png

Playable Home G2 (supersedes the earlier card layout)
  Entry: authenticated /home?field=1 on Vite dev or isolated Playwright.
  [Req 15-B/J] Edge-to-edge canvas. Notifications and Menu sit at the top.
  Both labeled gates and the hero share the meadow. Heroes, balances and Arena occupy the bottom dock.
  Resize, rotate, change insets and locale. Keep the canvas and position, check no scroll,
  ground coverage, walk depth, sprite bounds, gate hit areas and projected clicks.
  Test: PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-g2/raw/screenshots/{390,1440,insets}.png
  Run prior checkpoint specs in a disposable copy to preserve the original proofs.

Development checkpoint A2 (separate from the pilot below)
  Entry: authenticated /home?field=1 on Vite dev or the isolated Playwright test build.
  [Req 15-B/L] One resizing Phaser canvas and two localized gates.
  Backgrounding pauses updates. Leaving while an import is pending cancels
  mounting. A static Home, public /home-field-preview and unauthenticated
  entry do not need a Phaser canvas. See Step 1a for retry.
  Test: PLAYWRIGHT_SPEC=home-field-lifecycle.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-a2/raw/screenshots/lifecycle-{mobile,desktop}.png

Development checkpoint B (same authenticated development entry)
  [Req 15-G] Tap or click a gate, drag while holding, or walk with arrows/WASD.
  One field-entry per crossing with the captured hero. The movement spec stubs Arena to observe dwell frames.
  [Req 15-H] Tap open grass to route around solids. Tap a solid to stop at contact.
  A new destination cancels the pending request. Add &fieldDebug=1 for geometry.
  Test: PLAYWRIGHT_SPEC=home-field-movement.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-b/raw/screenshots/{mobile,desktop}-{1,2,3}.png
  Frames show spawn, the walk toward Arena and arrival. debug.png shows collision.

Development checkpoint D (same entry, simulated Arena in controls spec)
  [Req 15-C/G/K] Walk to a gate or focus it and press Enter/Space. The direct Arena
  button over the lower edge uses the same selected-hero decision. The controls spec
  in Playwright injects deferred start/resume mocks and tests retry.
  [Req 15-D/E] Both actions can start and resume after ten starts. Keep the fighter picker when there is no selection.
  With no selection, Arena opens Heroes. See Flow A for first login.
  [Req 15-F/J/M] Journal → Overview shows stats. Journey opens a localized
  dialog. Escape or Telegram Back unwinds one level. RU/EN preserves position.
  Test: PLAYWRIGHT_SPEC=home-field-controls.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-d/raw/screenshots/{hud,stats,journey}-{mobile,desktop}.png
  E1 interface: .agent/tasks/home-field-d/handoff.md

Development checkpoint E2a-dev (same authenticated entry as E1)
  [Req 15-A/G/I] Select Thalla. Check the lantern, idle and walk, reverse and stop.
  On the same screen, walking down, up and diagonally covers the same visible distance per second as walking sideways. A stalled frame advances at most 50 ms.
  Either reduced-motion preference freezes the sprite and skips travel animation.
  Changing fighters rechecks sheet availability and preserves the selected fighter's game.
  Test: PLAYWRIGHT_SPEC=home-field-thalla.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e2a-dev/raw/screenshots/{mobile,desktop}-{idle,walk,reverse,stop}.png

Development checkpoint E2a (same entry, isolated closed-pilot art exception)
  [Req 15-A/G/I] Thalla B sheet 3 arrives with gathering spores and an Arena pulse.
  Tap during arrival to cancel it and walk immediately. Reverse behind the foreground sprout,
  face down and wait for a blink. Shadows follow the feet. Either motion preference skips
  the introduction, ambient motion, ripple and transition and snaps to reachable positions.
  [Req 15-K/L] Journey rustles after dismissal. Arena brightens on successful entry. Back from prep
  returns to one meadow with a short arrival. Disposing the scene stops all effects.
  Test: PLAYWRIGHT_SPEC=home-field-effects.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e2a/raw/screenshots/{mobile,desktop}-*.png

Development checkpoint E1 (real runs)
  Start with npm run game:start and open /home?field=1 after login and character selection.
  [Req 15-K] Walk into Arena or use the shortcut, then confirm on the road. Wait for prep.
  Back returns to the meadow. Reload and use Continue to reopen the same run.
  The field query survives local login and navigation. After a rejected start, retry. After an uncertain start, check the run before retrying.
  Tap each gate and sign repeatedly under both motion settings. Only a fresh
  backdrop gesture, close or Back dismisses a blocked entrance.
  [Req 15-N] Abandon in prep, confirm, then choose Home on the summary.
  Check the refreshed balances, spawn and restored start action.
  [Req 15-F/G] Switching via Heroes cancels the walk. Journey and public preview never start runs.
  Test: PLAYWRIGHT_SPEC=home-field-playable.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e1/raw/screenshots/{mobile,desktop}-{clean,walk,resume,return}.png

Closed pilot E2b (authenticated /home, issue #11)
  Build with npm run game:build -- --mode closed-pilot. Serve tmp/closed-pilot/dist only in isolation.
  [Req 15-A/E] With HOME_FIELD_ENABLED=true and renderer phaser, Thalla B opens the field.
  Without a selection Arena offers the picker. In this build other heroes
  use static Home. Switch via Heroes to check access again. A query alone
  cannot enable the closed build. Ordinary builds use the registered roster.
  [Req 15-L] Test renderer recovery as described in Step 1a.
  Test: PLAYWRIGHT_SPEC=home-field-recovery.spec.js npm run game:test:e2e
  For repeat runs preserving evidence, use .agent/tasks/home-field-e2b/isolated.sh via bash.

H2 · Field windows (#11)
  Open authenticated /home with the scene enabled and again with static Home.
  [Req 15-B/J/M] Menu → Journal → Overview shows the current player and statistics.
  Open Journey. Back restores focus to Journey. Switch to Awards, expand a group
  and scroll. Switch to Overview and back to Awards. Preserve the scroll position.
  Browser Back, Telegram Back, Escape, the single header action and backdrop unwind
  one level each. A reload returns to Home. Direct /profile remains standalone.
  [Req 15-G/K/L] Cancel pending paths on entry and freeze the field until final dismissal.
  In static mode open and dismiss the same windows without mounting a scene.
  Test: PLAYWRIGHT_SPEC=home-field-windows.spec.js npm run game:test:e2e
  Local captures: .agent/tasks/home-field-h2/raw/windows/
  Contract and isolated reruns: .agent/tasks/home-field-h2/handoff.md

H3 · Field navigation (#11)
  [Req 15-B/J/M] On Home, tap the portrait for Heroes or the balances
  for Wallet. Menu opens Journal (see Flow E), Friends, Leaderboard,
  Shop, Library, Recipes and Settings. Open Notifications next to Menu.
  Change RU/EN without leaving Home. On a visible meadow the bell indicates
  inbound challenges. Friends and Notifications offer accept or decline once.
  Select a name from Friends or Leaderboard. The card shows the public name
  and rating, plus the place when opened from Leaderboard. No profile request
  is sent. Back restores the list and focused row. Send a challenge separately
  through Community → Friends. Opening a card must never send an invitation.
  A failed refresh preserves the code, focus and last list. Check the current
  invitation before allowing a repeat acceptance.
  Open a library entry or recipe. Back restores its list, then the menu, then
  the same field. Keep the hero still, return focus and preserve the active game.
  Resume an existing game even before the first battle. Confirm its run ID is unchanged.
  Test: PLAYWRIGHT_SPEC=home-field-navigation.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h3/raw/navigation/{390,1440}-{ru,en}-*.png
  Isolation and pilot checks: .agent/tasks/home-field-h3/handoff.md

H7 · Book (#11)
  [Req 11-E/F, 15-B/J/K] From Home choose Menu → Library or
  Recipes. In preparation use the Recipes shortcut. Switch between both
  indexes, search by title or ingredient and narrow the category. Check the full
  category name and count at 375 px, including Персонажи · 6. Only All
  repeats category labels beside each result. At 348 px and 125% check
  both tab icons align. Recipes show the full result name above the
  ingredients. A question mark represents a missing component. Its detail
  action is disabled. Read on
  the right on desktop, or turn to a single page on mobile. Open related
  entries or follow result → ingredient → recipes. Locked sections keep their
  thresholds. Tap the centered circular portrait to see the full picture.
  Back, Escape, backdrop or close restores article scroll and portrait focus.
  Revisiting an open recipe or article unwinds to it. Retry a failed article in place. Back restores the prior
  selection, search and scroll. A count indicates location in the current
  run, not a promise of fusion. Components must touch by an edge in the grid.
  [Req 2-A, 4-A/D] In prep select a stored item, open a recipe, minimize,
  reopen and return via Escape, header, browser or Telegram Back. Keep the
  same selection, grid, storage, offers, coins and Ready state without
  repeating game requests. Direct /wiki and /recipes remain standalone.
  Test: PLAYWRIGHT_SPEC=home-field-book.spec.js npm run game:test:e2e
  Captures and H9 rerun: .agent/tasks/home-field-h7/handoff.md

H3a · Woodland glass (#11)
  [Req 15-B/J/M] Open /home with Thalla. The HUD shows a cropped
  portrait, two balances, Menu and the Arena action. Open Menu by touch, then
  keyboard. Tab through Journal, Friends, Leaderboard, Shop, Library,
  Recipes, Settings, RU, EN and Close. Escape returns to Menu on the HUD.
  Notifications opens next to Menu on the meadow.
  Test: PLAYWRIGHT_SPEC=home-field-navigation.spec.js npm run game:test:e2e
  Captures and glass tokens: .agent/tasks/home-field-h3a/handoff.md

H4 · Heroes and skins (#11)
  [Req 15-B/J/M, 14-F] From the meadow portrait, the check marks your current
  fighter. The gold ring tracks the preview. Compare seven fighters without saving.
  Skins opens inside the same window. Only unlocked skins can be equipped, and
  equipping a skin does not select its fighter. Back cancels an unconfirmed
  preview one level at a time. Done returns unchanged. Select confirms a switch
  in Heroes. Wait for the save, retry failures in Heroes and
  preserve the original fighter on failure. Open a purchasable skin in Shop
  with the same fighter and selection. Back restores the preview.
  [Req 15-A/L] Preview a known alternative in Heroes and Shop. When the same
  sheet remains available, expect no still-meadow warning. Equip it and check
  the new portrait in Heroes and Home, the unchanged position and canvas,
  then reload and check the portrait and hero on the arena road.
  An invalid selection or a fighter without an eligible sheet uses static Home.
  Its portrait, progress and Arena action remain available. Selecting Thalla
  again restores her own game. No switch starts a new game.
  Test: PLAYWRIGHT_SPEC=home-field-squad.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h4/raw/frames/ and raw/pilot/390-thalla.png

H8 · Wallet and permanent skins (#11)
  [Req 4-X/Y/Z, 14-F, 15-J] On Home, tap either balance.
  Mycelium is fighter progress. Spore stays in the profile across runs.
  The item shop accepts only run coins. Choose a payment method and bundle
  to review the provider, amount and price. Back cancels before confirmation.
  Confirm once to request checkout. Pending or cancelled invoices do not
  grant Spore. Refresh balance reads the server, including after web checkout.
  Enter Shop from Wallet or Menu. Skins previews each fighter without selecting them. Confirm a direct
  purchase to buy and equip. With insufficient funds, keep the item and cost,
  compare bundle estimates, confirm the provider and price separately and
  return to the item. Recheck ownership and balance after uncertain responses. Equip other owned skins in Heroes. Enabled packs
  show odds and separate confirmations for rolls and duplicate exchanges.
  Test: PLAYWRIGHT_SPEC=home-field-wallet.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h8/raw/frames/ and raw/pilot/

H18.4 · Results frames (#11)
  [Req 14-I] From either Shop entrance choose Frames and open a tile.
  The check marks the saved frame, initially free Mushroom Edge. Compare
  Victory and Defeat, then switch between thumbnails. Mycelium and Amber
  Leaves are preview-only. Back, Escape or Telegram Back restores the tile.
  Another Back returns to the original Menu or Wallet. No run starts.
  In the synthetic test catalog only, review the name, price and remaining
  Spore. Back cancels. Top up and return to the same preview, then explicitly
  reopen checkout. Confirm changed terms again. If the response is lost,
  check balance and ownership before retrying. Apply a purchased frame
  separately. Reopen after a fighter change, restore C and reuse the owned
  frame without paying again. Changing account clears the preview.
  Tests: home-field-navigation.spec.js, home-field-wallet.spec.js,
  window-frames.test.js and .agent/tasks/home-field-h18-4/live.mjs
  Captures: .agent/tasks/home-field-h18-4/raw/gallery.html

Step 1: Home
  Screen: home → HomeScreen.js → HomeField.js
  [Req 15-A/L] Both rendering states share one HUD and the same run actions.
  With the scene enabled, the Phaser renderer uses the selected fighter's
  approved sheet. Check all seven fighters and their listed portraits in the ordinary
  build. Prefer the selected portrait’s sheet, then that fighter’s default.
  The closed B3 build has its own Thalla sheet. See docs/arena-plan.md.
  Playable controls: docs/home-field-playable-plan.md (G3), home-field-controls.spec.js and home-field-camera.spec.js
  Local captures: .agent/tasks/home-field-g3/raw/screenshots/{390,1440}.png
  Layout preview: /home-field-preview → HomeFieldPreviewScreen.js
  Layout preview screenshot: screenshots/home-field-preview/home-field-preview-mobile.png, screenshots/home-field-preview/home-field-preview-desktop.png
  Layout preview E2E: home-field-preview.spec.js — asserts 7x4 tile composition, object-layer placement, mobile safe-frame containment, and non-overlap.
  Above the fold with the renderer available (mobile, 390x844):
    - [Req 15-B] Walkable green field with selected mushroom chibi at lower-middle spawn
    - [Req 15-B] Arena entrance (top-right of field) with localized signpost text
    - [Req 15-B] Journey entrance (top-left of field) marked as under construction
    - Bottom panel with Heroes (fighter and level), Wallet (balances) and the Arena button without a daily quota.
    - Top right holds Notifications and Menu. Return focus to the visible bell when Notifications closes.
    - Menu offers Journal, Friends, Leaderboard, Shop, Library, Recipes, Settings and language. Journal → Overview shows statistics and run status.
    - A selected fighter sees movement guidance until the first move. Keep gate captions separate at 125% text size.
  Sees:
    - [Req 15-A] Selected mushroom chibi at spawn (idle animation)
    - [Req 15-B] Both Arena and Journey entrances visible inside mobile safe frame
    - “To the arena” / “К арене” opens the road. Its confirmation follows the selected fighter:
      - active run exists → Arena CTA reads "Continue run" / "Продолжить забег"
      - no active run → "Enter Arena" / "Войти на арену"
      - [Req 15-D] prior starts leave the gate available without a quota indicator
      - [Req 15-E] no active mushroom → choose a fighter before starting
    - Journey entrance marked “Путешествие · Скоро” / “Journey · Soon”
    - History via Journal, friends and leaderboard via Menu
  Actions and outcomes:
    - Tap a gate to walk there, or activate its focused button with Enter or Space.
    - [Req 15-C/G/K] Arena entry and the quick action share one guarded start or resume path.
    - [Req 15-K] If a solo start response is lost, read bootstrap. Open the saved run and original offers once. On a failed read Retry repeats the read. After confirmed absence an explicit retry may start a run.
    - [Req 15-F/M] Journey opens the under-construction dialog from the gate or profile.
    - HUD interaction cancels pending movement. While a panel is open, keyboard and pointer input cannot steer the hero.
    - Escape, browser Back or Telegram Back restores the previous view and focus. Tap the backdrop to dismiss.
    - [Req 15-J] Change language in the menu without replacing the scene or moving the hero.
  Expected:
    - [Req 1-G] Resume the selected fighter's existing run. Never start a duplicate.
    - [Req 1-H] Prior starts do not limit play
    - [Req 15-C] Starting solo opens round 1. Continuing restores the saved Workshop.
    - [Req 15-N] Returning Home after the run refreshes progress and balances.

Step 1a: Static Home and renderer recovery
  [Req 15-L] Interrupt the initial scene module request with a run in progress.
  Restore the connection. Retry respects forced fallback. After the server allows
  animation again, retry restores the field on the same page. Resume the same run.

  [Req 15-L] Open /home with HOME_FIELD_ENABLED=false, a renderer other
  than phaser, HOME_FIELD_FORCE_FALLBACK=true or an unsupported selection.
  Keep the Home HUD over a static backdrop. Verify field-static, field-retry
  and no canvas. No user preference is needed to enter or leave this state.
  Repeat with an invalid map, a missing or corrupted required asset, an
  unavailable renderer and a five-second startup timeout. A missing optional
  prop alone may be skipped. Check home_field_fallback with the corresponding
  reason forced, schema, atlas, webgl or timeout. Discard late scene callbacks.
  Verify Menu, Notifications, Heroes, Wallet and the primary Arena action
  remain usable. Walking and plot editing require a working scene.
  Try recovery. Respect current server restrictions and selected appearance.
  A successful retry restores a single scene without starting a game.
  A persistent restriction leaves the actions available on the same route.
  Test with no run and with an active run. A new start sends one request.
  Resume preserves the same ID, shop offers and backpack with zero starts.
  Open Workshop, Arena and the recap in both states. Old replay links and
  Journal must continue to work during renderer failure.
  E2E: home-field-recovery.spec.js, home-field-lifecycle.spec.js,
  home-field-controls.spec.js, home-field-port.spec.js

  Shop checks in either state (H8):
    - Direct purchases, pack odds, guarantees, pity and duplicate counts follow the enabled catalog.
    - Only offer exchange when spare copies meet the configured threshold.
  Skin picker expected:
    - Default packs stop rolling when all unique skins are owned.
    - Duplicate-enabled packs can still roll owned skins as extra copies, and
      capped duplicate packs stop rolling when every configured copy limit is
      reached.
    - Burn exchanges preserve one/equipped copy before granting a random
      eligible pack target; configured rules may prefer or require an unowned
      target.

Step 2: Prep Screen (Round N)
  Screen: prep → PrepScreen.js
  Screenshot: screenshots/run/solo-02-prep-round1.png and screenshots/run/solo-02-prep-round1-desktop.png (round 1), screenshots/run/solo-05-prep-round2.png (round 2)
  Condition: state.gameRun exists
  Workshop [Req 2-A/F/H, 4-D/E/F/G/AA, 11-E/F, 15-K]:
    - From the meadow, enter Arena or resume the same run. The full-screen
      Workshop replaces the field, site header and navigation. No Phaser canvas
      remains. The Workshop and full-screen battle share the C2 cavern
      with its gate centered behind the panel. Entry and final results keep
      the forest. The Workshop also opens from static Home.
    - On phones Workshop sits above the round and win count on the left.
      Coins sit above five life hearts on the right, with a separate full-height menu button. Desktop combines both rows. The menu opens Notifications, Friends, Settings
      and End run with a penalty. Before confirming, compare run points before and after
      the penalty. Cancel keeps the run and coins and returns focus to Menu.
      Recipes and Start battle (Ready in challenges) stay at the bottom. Minimize the book
      to keep the selected recipe while editing.
    - On phones the 6×6 board has a vertical Storage strip on its right
      (Запас / Stock). Empty slots are decorative. When the strip fills,
      scroll vertically or use the two arrows together below the slots.
      They appear only when the items no longer fit. Lives are shown as hearts.
      Above 860px the shop stays visible on the right with a vertical Storage
      strip between the backpack and shop. Compact offers keep their size and position through purchases.
      When the shop is at least 406px wide, show three cards above a centered
      pair. Put the price at top left, the role at top right, then the name
      and stats below the illustration. Use a smaller illustration below
      550px of shop width to clear the price. Only purchases confirmed
      on this visit leave a Purchased marker. Reload or refresh starts with
      the current offers. An empty shop explains whether refresh is affordable.
      During placement the shop cannot sell or refresh. Back to shop and Auto
      appear below the board without moving Recipes or Start battle.
      On phones compact offers form a row of three and a centered row of two.
      After purchases center the remaining cards in each row. Each illustration
      sits to the left of its price and role badge. All five prices should fit
      above the bottom actions during first purchase, including at 320×568.
      Role badges stay inside the top right of each item. The list button beside Shop reveals
      names, effects and stats. The grid button restores compact cards. Refresh shows the current price. Drag
      directly to the grid or tap to buy.
    - [STATS-3] Match shop and backpack role badges to the summary sword
      (damage), shield (armor) and purple spiral with a gold star (stun chance).
      Speed uses a light wing on a boot. Tab shows a rounded focus outline.
    - [STATS-2] Below the board, show nonzero backpack bonuses in one row
      at all widths. Each button pairs a colored icon with a signed value
      (including % for stun). Its accessible name includes the localized stat
      and value. Tap, click or Tab to reveal the stat name. Another bonus
      replaces it. Repeat activation, Escape, blur or pressing elsewhere
      closes it. Keep the board, lower prices and actions stationary.
      Checking a bonus preserves placement and Escape closes the hint first.
      When the mobile shop tutorial covers the row, omit it from the tab
      order until the tutorial moves or closes.
    - A tap purchase selects the new instance in Storage, even for a second
      copy of a starter item. Choose a cell or Auto place. Back to shop
      cancels placement and keeps the purchase. Select the item for the
      usual Move, Rotate, Auto place and Sell actions.
      Opening the Stock menu keeps the shop on screen and shows footer Auto.
      Switch between slots with the menu open. Both Auto buttons target the
      last selected instance, even for identical copies. With no space, keep
      the selection, reason and Auto available. Cancel or successful placement
      clears the selection and hides Auto. Move enters cell selection and
      hides the shop on phones. A rejected tap or board
      drop keeps the same instance selected. Auto tries the current orientation
      across the board before rotating Stock clockwise. Tap the suggested anchor
      to accept that fit. If no orientation fits, free space and try again.
      An active bag draft keeps its chosen orientation.
    - The current fighter names the first affordable non-bag offer. The bag
      hint names the first affordable bag. Only that card is highlighted.
      Ready remains available with a quieter outline until placement. Closing the hint dismisses one step, Skip ends training.
      After purchase the guide points to footer Auto when a fit exists. The scroll arrow
      still reveals hidden cells for manual placement. Escape closes the
      item menu and restores the Stock hint.
      After placement, suggest buying and packing more items before Fight
      only if another non-bag item is affordable. Players can still fight immediately.
      After reload, open the purchased item in Storage and choose Move
      (Переместить) or Auto place. Skip persists. Friends and battle playback
      never share the screen with a second tutorial popup.
  Above the fold on mobile, check the header, board, Storage strip and bottom controls.
  Desktop note: HUD above a cohesive two-column workspace; backpack + inventory on the left and shop on the right with aligned column top edges; Ready button visible without scroll
  Sees:
    - Round HUD: "Раунд N" / "Round N"
    - Stats HUD: Coins C, Wins W, Lives L
    - The abandonment confirmation shows the projected rank penalty.
    - [Req 2-A, 2-F] Unified grid, `BAG_COLUMNS = 6` wide — the base inventory occupies the top-left 3×3 (9 cells) and is always visible; the remaining cells are empty bag area (faint dashed borders, drop targets for bags). With no extra bags activated, at least 36 cells render.
    - [Req 3-A, 3-B] Round 1: 2 preset items at base-inventory (0,0) and (1,0)
    - Container zone (purchased but unplaced items)
    - [Req 4-D] Shop with 5 items + prices
    - [Req 4-G] Refresh button with cost label (1 or 2 coins)
    - Dragging a sellable owned item shows its refund over the bottom actions on mobile or in the center of the dimmed shop on desktop. The heading, balance, board, stock and buttons keep their positions. Only dropping inside the outlined target sells. Canceling, missing or dragging an offer never sells. A coin flies to the balance after server confirmation unless motion is reduced.
    - Start battle for solo or Ready for challenges
    - End run in Menu
  Action: Buy items, arrange them and start the battle.
  Expected:
    - [Req 4-AA] A shop drag shows art under the grabbed point and a coin debit label below the target cell right corner. A valid drop buys and places in one operation; rejected/canceled drops spend nothing. Holding the finger near a viewport edge scrolls the page during drag; release stops scrolling. Reload preserves the purchased placement.
    - [Req 4-E] Coins deducted per item price on buy
    - [Req 4-F] Shop offer persists across page refresh
    - [Req 4-J] Selling same-round item returns full price
    - [Req 4-K] Selling older item returns half price
    - [Req 2-G] Buying and activating a bag runs the 2D first-fit packer: bags land alongside the base inventory in the first free cell (e.g. `(3, 0)` for a 2×1 bag), not below it, and the grid only extends downward when no alongside slot fits.
    - Tapping an item or bag in Storage or Backpack selects its exact instance and opens a single-column context menu without mutation. Move keeps it selected for a destination cell; Rotate, Auto-place, Storage and permitted priced Sell are in the menu. Outside input and Escape dismiss it.
    - Pointer drag shows the artifact or bag artwork under the grabbed point, preserves the grabbed cell, previews the whole footprint, and persists a valid drop immediately. Invalid drops leave the original placement unchanged and explain the conflicting cells.
    - [Req 2-H] Drag a bag by an empty usable cell; an occupied cell grabs its item. Tap alone does not move a bag. The starter bag is fixed. Tap a free cell for bag actions or choose any supporting bag from the item menu by touch, mouse or keyboard. No permanent label list. Only occupied cells dim bag art. Move, drag and Auto carry items wholly inside the original rotated mask by the same offset. Rotate turns fully contained items with the bag, including after Move redirects a blocked turn. Items across a seam go to Storage intact in the same save; invalid drops, no-op drops and cancellation change nothing. Preview highlights affected items and shows their count before release.
    - Selection opens a floating menu within the viewport. Dragging into Storage returns an item. The sale target shows its refund before release. Escape or outside input cancels selection.
    - A single item may span adjacent bags when every footprint cell is covered and empty.
    - Placement, rotation and removal persist across reload; failed saves roll back the client position. A stale loadout revision reloads the authoritative run and its Storage instead of overwriting another write. Existing persisted bag dimensions remain part of that revision, even when the rendered mask has a different physical orientation.
    - signalReady() called → POST /api/game-run/:id/ready
    - Navigate to replay screen (automatic)

Solo rounds from Step 2 to Step 3 [Req 6-M]
  Ready opens the arena with no mode prompt. The default 2× speed enables
  reactions. Tap the active speed again for 1× during this round. A saved
  4× or 8× starts an automatic round. Select 2× for reactions next round.
  All speeds use standard solo Elo, rewards and season progress exactly once,
  including skipped reactions and rounds without an eligible attack.
  On steps 2–4 repeat three directions within 5.4 seconds if an attack qualifies.
  A long battle can offer up to four prompts. Expect the next one after 4–6
  steps or later for six seconds of active 2× playback. In projected battles
  of 30+ steps the last two prompts spread out across the remaining playback.
  After the first recorded armor wear, the turn header says “Armor weakens”.
  Tap a hit or open the book to see the target’s wear for that hit. Older
  replays without wear keep their original numbers and labels.
  Each prompt resumes at its own strike. The pad is
  directly above your fighter. Neither fighter changes position for the prompt.
  Return to the first direction for dodge or continue around the pad for power.
  The first prompt of the fight says “Repeat the arrows”. Later prompts show the action only.
  Watch the attacker slow into the wind-up. Each correct key responds at once.
  After the third key, distinguish input completion from server confirmation.
  Verify the dodge or powered strike at contact and the return to normal speed.
  In combat and replay, show HP saved by a dodge or bonus damage from a
  power strike. Use the recorded damage difference. A dodge never heals.
  A successful dodge leaves a turquoise trail without a recoil pose even
  when some damage remains. A power strike glows gold and flashes at contact.
  Distinguish a wrong arrow, timeout and an unconfirmed combination.
  A voluntary skip shows no error. Temporary errors stay out of saved replays.
  With reduced motion, check the same steps and numbers without movement.
  Check the damage adjustment in the log after a successful input. Skip, wrong
  input, expiry or switching to 4×/8× keeps ordinary damage. After two timeouts,
  answer the next eligible prompt. Selecting 4×/8× ends input for this battle.
  Hide the tab during wind-up and return to one prompt on the active arena.
  Switch tabs after the first direction and continue with the same time left
  less the time spent away. An expired prompt cannot be retried. Pausing playback before a prompt
  never starts the input clock. Reload after a
  disconnection and verify the same battle settles once without a second chance.
  With BATTLE_REACTIONS=0 or in challenges, combat remains automatic.

Step 3: Battle replay
  Screen: replay → ReplayScreen.js → Arena.js
  [Req 6-I, 7-C] The server resolves combat. Solo ghosts use a character
  preset and purchased items. Playback and seeking never change the result.
  [Req 12-B, 13-B–G] Ready or a missed challenge opens the full arena.
  Read round and step above the duel. With both battle sheets available,
  two rows show portraits, nicknames (hero names when absent), roles and
  HP above the fighters. Contributions stay with their owners. Each recipient
  gets the matching fire, frost or biostasis icon, including retaliation
  against the attacker. The shield shows blocked damage and the red number
  shows HP lost. A full block shows just the shield and amount.
  [Req 13-E] Replay an older battle after changing portraits. Check both
  recorded portraits in the header, log and bags, including looks the viewer
  does not own. For each known look without a dedicated drawing use the same
  fighter’s default sheet for that side through the final pose. Check two
  alternatives together and Dalamar default against Kirt 1. For invalid or
  conflicting IDs, a missing sheet, a broken PNG or a timeout, check both
  portraits, framing, speech and playback in the fallback scene.
  [STATS-3] Under each contributing item, pair the matching stat icon with
  the signed value. The spiral and percentage mean Шанс оглушения / Stun chance.
  The log spells out the chance. Only an applied stun gets a separate
  spiral without a percentage above a living target. It stays until the
  skipped turn, which has its own speech bubble.
  The full scene has one row with Play/Pause, 2×, 4×, 8×, book and bag.
  Tap the selected speed again for 1× on this replay only. Play/Pause shows 1×.
  During a live solo round with reactions enabled the chosen speed holds
  through the last hit, even after input ends. In a long recording,
  Play/Pause shows the accelerated speed while the selected button keeps
  the saved choice. The Journal retains its compact controls.
  The book opens the current event in the battle chronicle. Use the round/turn
  selector to inspect any recorded event without moving playback. The line
  shows the attack, block, recorded HP and effects grouped by their trigger.
  Open attack or defence for item contributions. Tap an effect or its item
  on the arena to see its source, trigger and target. Whole turn returns to
  the same event. A shield, damage or skip bubble opens its event directly.
  A pending stun opens the hit that applied it. No result button appears at
  start, step changes or end.
  The bag opens a read-only grid. Switch between the two portraits to
  compare equipment. Both dialogs pause the replay without moving the arena. Close, Escape or Back returns focus to the invoker.
  If a seek removed the opener, focus the new result or the book without scrolling.
  Resume explicitly. Touch, Enter and Space activate the focused button.
  In the portrait fallback the current event still toggles playback.
  Seeking shows the recorded outcome immediately without repeating the hit.
  Resuming starts a full interval at the chosen speed. At 2× follow the
  wind-up, contact, guard or recoil and return. A full block has no injury
  reaction. The number appears at contact. Effect icons persist on pause and with reduced motion.
  At 4× the lunge is shorter. At effective 8× or faster
  only the current hit remains. The log retains every event.
  Use the fixed footer to jump to the selected event.
  After completion the log is read-only. Collapse the result to inspect it.
  The current run shows a collapsible reward dialog with the next destination over the stopped battle.
  Standalone links offer Home. An unavailable entry offers Retry and Home.
  Field Journal keeps its own viewer and Back stack (Flow E).
  E2E: home-field-arena.spec.js, home-field-journal.spec.js
  Captures: .agent/tasks/home-field-h10/raw/{pilot,arena}/

  When the current round ends, inspect the reward dialog (replay-rewards).
    - [Req 9-A, 10-A] Outcome, spores, mycelium and solo rating change when present
    - [Req 14-E] With progression data, replay-rank shows level and
      progress. Verify level-up-toast and tier-change-toast on promotion.
    - Expand the battle summary and compare both fighters. Continue once.
    - Wins, lives and coins appear on the next Workshop HUD.
  Sees (when abandoning from prep):
    - [Req 1-F] A confirmation dialog explains the season-rank penalty
    - Cancel closes the dialog and keeps the player on prep
    - Confirm ends the run and opens the runComplete recap with the penalty visible
  Action: Watch replay auto-play (or adjust speed / click log)
  Expected:
    - [Req 13-C] Replay matches the last battle of the active run:
      button shows "В мастерскую" / "To workshop" → continueToNextRound()
    - [Req 13-C] Replay matches the last battle of the finished run:
      button shows "К итогам забега" / "Run recap" → routes to runComplete via
      onReplayFinish
    - [Req 13-D] Standalone replay, including while preparing a different run (Flow E):
      button shows "Домой" / "Home", no rewards card, preserve the current offer
  Action: Select the indicated destination
  Expected:
    - Mid-run: continueToNextRound() called → next round prep
    - [Req 11-E] If the completed round produced artifact fusions, the next prep entry shows the fusion reveal first and blocks prep edits until it completes.
    - Run ended: navigate to runComplete
    - Standalone: navigate back to home

Round rewards · H11 · Flow B and Flow C
  The first fight opens without a tip above the HUD. The first reward
  retains its own dismissible tip unless training was skipped in the workshop.
  After each round the ribbon appears above both fighters. Medallions show
  the rewards. Tap the sealed scroll to compare both fighters over the rewards.
  Back returns focus to the scroll without replaying the reward animation. The action button names the next screen.
  Win, defeat and draw have distinct titles and colors. Only wins sparkle.
  Show remaining lives when supplied. Separate round results from run end.
  The server has already applied rewards. The first tip explains mycelium.
  Choose equipment on the next visit to the workshop. Back, Escape and Telegram Back collapse the result, restoring HP and controls. Open the
  log, then use Show result to return. The solo level meter uses the live response when available.
  Choose To workshop (fusion before tutorial), or Run recap to visit the
  /run-complete/:gameRunId screen after the final round. Reload in the same
  tab can recover that final replay before leaving. Standalone history has
  no continuation or awards. Journal Back keeps its record and scroll.
Step 4: Run complete
  Screen: runComplete → RunCompleteScreen.js
  [Req 1-E/F, 9-B/E/F/G] Check completion at maximum losses or rounds and
  confirmed abandonment. The recap leads with outcome, mycelium, spores
  and rank progress. Check completion bonuses against the settled total.
  The upper corners follow the results panel in all three outcomes and when
  reading details (14-I). Mushroom Edge is the default. Bootstrap restores an
  eligible saved profile choice across fighters and devices. On failure show
  Mushroom Edge then plain trim. Keep the controls and disclosure available,
  leave the saved choice alone and retry the artwork on re-entry. Signing out
  clears the local profile. In the live shop A and B remain preview-only.
  See .agent/tasks/home-field-h18-3/raw/gallery.html.
  After defeat, a red heading, Watch last battle (if available) and Try
  again lead back into play. A clear or challenge win highlights earnings,
  badge previews and Home in gold. Early exit stays neutral. Play again
  and Home retain their positions while the middle scrolls. Expand Run
  details for wins, losses, rounds, win rate, lore, peak rank, scoring,
  season rules, last battle and bonuses. A negative score at zero includes
  a floor explanation. Season rules expands the rank lore and scoring
  rules. When a replay exists, Watch last battle precedes the achievement
  count for either outcome.
  The achievement count precedes Run details. During reading the header
  shrinks and the same disclosure button stays above the scrolling content.
  Expand the localized achievement count for all badges and their New or
  Already earned markers. An empty run shows a quiet message instead.
  Home refreshes the meadow balances.
  The paired Thalla illustration follows the viewer's settled fighter.
  On direct solo completion, fall back to lastRound.mushroomId if player
  lacks the fighter ID. Verify the illustration before reload. Watch the
  last battle and compare its log to the original before returning Home.
  Missing art falls back to that fighter's portrait or the forest.
  Only Play again or Try again starts a new solo run. An unavailable recap can be
  retried without starting or settling a run.
  E2E: home-field-rewards.spec.js, home-field-arena.spec.js,
  home-field-workshop.spec.js, home-field-journal.spec.js
  H17 recap: .agent/tasks/home-field-h17/raw/gallery.html
  Historical evidence: .agent/tasks/home-field-h11/raw/pilot/
  closed-pilot-{round,final}-{375,390,1440}-{ru,en}.png and JSON sidecars

Local results frame study (A1, Req 14-I, outside live navigation)
  Open the results window frame preview. Mushroom Edge is the initial
  frame. Select Mycelium or Amber Leaves to try it on the same recap.
  Next result cycles through clear, loss and early exit using examples.
  Expand and collapse badges or details. An exit without badges shows
  the empty message. On image failure keep the selected name, indicate
  fallback to Mushroom Edge or plain trim and allow retry. Close, Escape,
  browser Back and Telegram Back discard the preview and focus its opener.
  Reopening starts with C. No run starts or rewards, ownership, balance or
  profile changes occur. The live Shop and Wallet remain separate until A4.
  E2E: PLAYWRIGHT_SPEC=home-field-frame.spec.js npm run game:test:e2e

  After Home, verify the ended game is cleared and the updated run history,
  season progress and achievements are available in Journal.
```

```
Step 5: Achievement Journal
  Screen: profile → ProfileScreen.js
  Shared link (signed in):
    - /profile and the player's own link show their profile.
    - Another player's link keeps its URL through reload and shows a localized
      unavailable notice and Home action instead of a roster or share button.
    - Browser Back returns to the previous screen without resetting an active run.
  Above the fold (mobile):
    - Season identity card with current level, total points, progress bar, and next-level text
    - Achievement Journal heading
    - First grouped achievement cards
  Sees:
    - Season of the Deep Ring / Сезон Глубокого Кольца identity
    - Season, General, and per-character achievement groups
    - Earned badges with lore text
    - Locked badges with locked state and hidden lore details
    - Group counters showing earned / total
  Action: Open /profile directly or follow your own profile link.
  Expected:
    - Uses server-persisted `bootstrap.season.achievements`
    - Does not fabricate earned state from client-only recap data
    - On Home use Menu → Journal → Awards to inspect badges without leaving Home.
    - Mobile layout remains a single readable column with no horizontal scroll
```

```
Step 6: Fusion Recipes
  Screen: recipes → RecipesScreen.js
  Screenshot: screenshots/02c-recipes.png, screenshots/02c-recipes-desktop.png
  E2E: fusion-ui.spec.js, home-field-book.spec.js and screenshots.spec.js
  Above the fold (mobile):
    - Recipes heading
    - First fusion recipe card
    - Ingredient artifact visuals and fusion-only result visual
  Sees:
    - [Req 11-F] All recipes from `app/shared/artifact-fusions.js`
    - Ingredient names
    - Result name, localized description, and visible stats
  Action: Open /recipes directly.
  Expected:
    - Direct links open the standalone list. Menu → Recipes opens the book on Home.
    - Recipe cards render without broken artifact visuals or horizontal overflow
```

**Flow B summary**
```
home → start game → prep round 1 → ready → replay (autoplay) →
  ↳ replay finishes → rewards and Continue →
  ↳ continue → prep round 2 → ready → replay → ... →
  ↳ run complete (max losses or max rounds) → home

Ready opens playback. Rewards appear in a dialog over the stopped arena.
Continue advances to the next Workshop or opens the final recap.
```

---

## Flow C: Challenge Mode

Open Friends or Leaderboard from Menu, or Notifications from the bell.
The three tabs share one window. The ranking shows your name and rating
even outside the top 100. In Friends, copy My code or share its invite
link. Enter a different player's code under Friend code. Invalid entries
remain editable. Add a friend by code and send a run challenge.
Both Friends and Notifications show pending invitations with the sender
or recipient on a separate line. Only incoming invitations offer Accept
and Decline. Responding takes visual priority over adding a friend.
An active run blocks another challenge. Decline removes the invitation.
On acceptance the recipient enters prep and the sender can resume the same
game after the inbox updates. Back returns to the original menu button.
See home-field-community.spec.js and challenge-run.spec.js.

```
Step 1: Send Challenge
  Screen: home → HomeScreen.js
  Action: Click "Challenge" next to a friend
  Expected:
    - POST /api/friends/challenges creates a run invitation
    - [Req 8-F] Challenge created with 1-hour expiry

Step 2: Accept Challenge (other player)
  Screen: home → HomeScreen.js
  Sees:
    - Incoming challenge in Friends or Notifications with Accept and Decline
  Action: Click "Accept"
  Expected:
    - [Req 8-A] Shared game run created for both players
    - The recipient enters prep and the sender resumes from Home

Step 3: Challenge Prep
  Screen: prep → PrepScreen.js
  Sees:
    - Same as Flow B Step 2
    - [Req 8-B] Ready button; must wait for opponent to also ready
    - Opponent ready status indicator (SSE-driven)
  Action: Click "Ready"
  Expected:
    - [Req 8-B] Both must signal ready before round resolves
    - [Req 8-G] Cannot see opponent's coins or loadout
    - Round resolves when both ready → replay

Step 4: Challenge Resolution
  Same as Flow B Step 3 (replay autoplay and reward dialog), except:
    - [Req 8-D] If one player hits 5 losses, the other wins
    - [Req 8-E] Rating updated once at run end (batch Elo), not per round
    - [Req 9-C] Winner receives +10 spore, +5 mycelium bonus
    - Both players are navigated to the replay screen simultaneously by
      the useSSE.round_result handler (the server pushes the event to
      both connected clients once both players have signaled ready).
```

---

## Flow D: Retired single-battle entry

The old standalone shop, battle preparation and results screens have no
entry point. Start solo through Flow B or accept a challenge through Flow C.
Previously recorded battles remain accessible through Flow E. Opening a
recording must never start another battle or credit its rewards again.

---

## Flow E: Replay from History

```
Step 1: Home or History Screen
  Screen: home or history
  Screenshot: screenshots/08-history.png
  [Req 13-B] One entry per game run. Open its summary, then choose a round.
  Direct /run-summary/:gameRunId keeps its standalone list of replay links.
  On load failure, keep the address and offer Retry or Home. Ignore responses
  after leaving the summary. Malformed escapes in profile, run-summary or
  game-run IDs return Home without starting a run.

H5 · Field Journal (#11)
  [Req 9-G, 13-B–G, 15-M] Menu → Journal. The four controls stay above the
  scrolling list. Overview shows player, current fighter stats and run status.
  Expand a played character for progress. Season shows current and peak ranks,
  points and next rank. Awards groups earned and locked badges by season,
  general milestones and character. Read each condition from the catalog. Reading awards grants nothing.
  History shows the bootstrap list (up to ten games). Filter by Solo or Challenge.
  Distinguish an empty history from an empty filter. Keep name and date
  through loading and retry. Show the round in the replay header.
  Select a run, see the record and select a round
  to watch its replay. Failed requests can be retried or dismissed.
  The same window shows two fighters, HP, speech, current event and speed.
  Pause or resume with the event button. Expand bags or the full combat log
  on demand. Back restores the selected round,
  then the filtered list, scroll and focused run. Home at the end dismisses
  the entire stack to the same field. No round rewards or Continue here.
  E2E: home-field-journal.spec.js
  Captures: .agent/tasks/home-field-h5/raw/frames/

Step 2: Standalone Replay
  Screen: replay → ReplayScreen.js
  Sees:
    - Full replay (same as Flow B Step 3)
    - No active run, or a different run still in preparation. No rewards from that run.
  Action: Watch to end
  Expected:
    - [Req 13-A] Button shows "Домой" / "Home" (NOT "Continue")
  Action: Click "Home" → return home with the current run and shop offer intact
```

---

## Flow F: Reconnection

E2E: coverage-gaps.spec.js tests Req 12-D (state survives page refresh).
Recovery tests use session-recovery.spec.js and .agent/tasks/home-field-h12-fix/measure.mjs.
Screenshots are in .agent/tasks/home-field-h12-fix/raw/build/.

```
Step 1: Player disconnects mid-run
  Expected:
    - [Req 12-A] Server state is authoritative; no data lost
    - [Req 12-D] Shop offer, loadout, run state survive page refresh

Step 2: Player reopens app
  Expected:
    - A bootstrap outage or interrupted request preserves the session and URL.
      Retry reads the current route once without starting another run. Log out
      explicitly ends the session. A 401 clears access and returns to sign-in.
      No private cached screen is shown before session verification.
    - refreshBootstrap detects activeGameRun
    - [Req 12-B] If combat completed while away (challenge mode), the
      missed battle opens in the Arena. Continue after the reward dialog.
      A previously acknowledged round must not interrupt the next preparation.
    - [Req 11-E] If that missed transition produced artifact fusions, the reveal is still queued after replay continue.
    - Navigate to prep (if mid-round) or replay (if round resolved)

Step 3: Challenge idle timeout
  Expected:
    - [Req 12-C] Challenge runs with no ready/unready activity for
      CHALLENGE_IDLE_TIMEOUT_MS (5 min) are auto-abandoned by the server.
      Both players notified via SSE with endReason='timeout'.
    - Solo runs: no server-side timeout (player can resume any time
      via refreshBootstrap).
```

---

## Flow G: Settings

Menu → Settings opens over Home and pauses movement when the scene is active.
Language, replay tutorial, reduced motion and battle speed remain reachable
on the short sheet. Save posts settings without a bootstrap
refresh. Changing language saves only language. Back discards an unsaved
battle speed even after changing language. Failed saves preserve the draft
and offer retry. A scheduled tutorial waits until prep. Back restores menu focus.
Reload and reopen Settings to verify the saved values (home-field-community.spec.js).

```
Step 1: Open Settings
  Screen: settings → SettingsScreen.js
  Screenshot: screenshots/14-settings.png
  Sees:
    - Language dropdown (RU / EN)
    - Reduced motion checkbox
    - Battle speed dropdown (1x / 2x)
    - Save button
  Action: Change settings, click Save
  Expected: Reopen Settings and verify the saved preferences.
```

---

## Flow H: Support Admin Gacha Authoring

E2E: support-admin-ui.spec.js tests Req 14-F.
Screenshots: screenshots/02i-support-admin-gacha-desktop.png,
screenshots/02i-support-admin-gacha-mobile.png

```
Step 1: Open Gacha Tab
  Screen: supportAdmin → SupportAdminScreen.js
  Above the fold (mobile):
    - Support/Gacha tab switch
    - Token, actor, approval inputs
    - Load Catalog button
  Desktop note: Gacha catalog and top authoring forms use two-column admin
    layout; season and collection panels align across the top row.
  Sees:
    - Token-gated admin credentials
    - Gacha tab selected
  Action: Enter token + actor, click Load Catalog
  Expected:
    - [Req 14-F] `/api/admin/gacha/catalog` returns seasons, collections,
      packs, items, season-plan image rows, plan coverage, and asset picker
      options
    - The Season Plan panel is the first gacha authoring surface and renders
      without horizontal overflow
    - Advanced catalog metrics, pack table, and Fixture Import / Export remain
      available from the collapsed Advanced Catalog Tools section

Step 2: Upload And Tune Season Plan Images
  Sees:
    - Season selector
    - File upload control for one or more images
    - Character selector
    - Rarity selector
    - Chance weight input
    - Target pack selector
    - Per-character coverage tiles showing count, target, and missing content
    - Uploaded image rows with thumbnail, character, rarity, weight, status,
      calculated chance, Save, and Remove controls
  Action:
    - Select a season
    - Upload one or more images
    - Choose the mushroom character for the images
    - Adjust rarity, status, and weight on an uploaded row
    - Save the row
    - Select a target pack for the same season
    - Add ready images to that pack
  Expected:
    - [Req 14-F] `/api/admin/gacha/plan-items` stores uploaded images as
      season-plan rows and writes an audited `gacha_plan_item_create`
      support action
    - Updating a row writes an audited `gacha_plan_item_update` support action
    - Promoting ready rows writes audited `gacha_plan_promote_pack_items`
      support action and creates or updates DB pack items whose asset ids point
      at runtime-ready season-plan portrait assets
    - Coverage immediately shows which characters have enough planned content
      and which are still missing images
    - Per-image chance is derived from the selected season plan's total weight

Step 3: Author Season, Collection, Pack, And Items
  Sees:
    - Season form with id/name/status/date fields
    - Collection form with id/name/status/date fields
    - Pack form with id/name/status/price/roll-size/date fields
    - Rule JSON editors for rarity weights, slots, guarantees, pity,
      duplicate policy, burn rules, and metadata
    - Pack item rows with asset id picker, rarity, weight, copy cap, metadata
  Action:
    - Save season
    - Save collection
    - Save pack
    - Add two asset rows and save items
  Expected:
    - Pack appears in the catalog table
    - Validation panel reports item errors before items are saved
    - Saved items refresh the catalog and validation state

Step 4: Validate And Publish
  Sees:
    - Preview, Publish, Disable, and Expire controls
    - Validation issue list
    - Release Checklist panel
    - Odds Preview and Roll Simulation panels
    - Asset Policy Mapping recommendations
    - Live/Draft Diff panel when editing from a cloned draft
  Action: Click Preview, then Publish
  Expected:
    - Validation result is ok with no issues
    - Release checklist reports ready; blockers prevent publish and show the
      missing release fields
    - Odds preview and roll simulation render without horizontal overflow on
      desktop and mobile
    - Published pack status is active and review status is approved
    - Operator action is audited by the backend support action path

Step 5: Export And Import Fixture
  Sees:
    - Fixture JSON textarea
    - Dry run toggle
    - Preserve approved packs toggle
    - Export, Dry Run, and Import controls
  Action: Export current catalog, dry-run the fixture, then import it
  Expected:
    - [Req 14-F] Export returns a versioned `gacha-admin-fixture/v1` JSON body
    - Dry-run reports planned season/collection/pack/item operations without
      mutating rows
    - Applied import refreshes the catalog and writes an audited
      `gacha_fixture_import` support action
    - Approved pack fixture imports require explicit preserve-approved mode and
      must pass validation plus the release checklist
```

---

## Screen Inventory (complete)

| Screen ID | Component | Entry points |
|---|---|---|
| `auth` | AuthScreen.js | App launch (no session) |
| `home` | HomeScreen.js and HomeField.js | Login, run complete, character re-pick. Shared actions with or without a canvas. |
| `characters` | FirstPick.js and FieldSquad.js | First choice after sign-in or direct roster route |
| `prep` | PrepScreen.js | First-pick auto-start, continue round, resume |
| `replay` | ReplayScreen.js and Arena.js | Ready, history link, reconnection. Only the current round offers rewards and Continue. |
| `runComplete` | RunCompleteScreen.js | Run ends (any reason) |
| `history` | HistoryScreen | Direct history route |
| `runSummary` | RunSummaryScreen.js | History entry or shared run link |
| `profile` | ProfileScreen.js | Direct profile link |
| `friends` | FriendsScreen.js | Direct friends route |
| `leaderboard` | LeaderboardScreen.js | Direct leaderboard route |
| `settings` | SettingsScreen.js | Direct settings route |
| `supportAdmin` | SupportAdminScreen.js | `/support-admin` internal route |
| `wiki` | WikiScreen.js | Direct library route |
| `wiki-detail` | WikiDetailScreen.js | Wiki entry click |
| `recipes` | RecipesScreen.js | Direct recipes route |

Home menu actions use FieldWindow on the current route. The separate routes
above preserve existing links. Round rewards open inside the Arena.

The workshop guide uses the run fighter’s name and first-pick illustration in
the selected language. Follow the pointer to the named offer. On desktop
the hero stands between the bubble and the target. Expect 12–16 px
between the group and the card when space permits, including when a sold slot
lies between the board and that card. Empty stock slots may also be covered.
If another offer or the mobile shop header intervenes, check the marker at
the target edge. The price, other offers, refresh, list toggle and Fight
stay usable. On a short phone, switch to the list with the last offer marked.
The list scrolls to it while Close stays below the HUD. Scroll away and use
the arrow to return focus to the offer. Changing offers or views moves the
guide briefly. Scrolling and resizing track the target immediately. Two gold
pulses settle into a static outline. Either reduced-motion preference skips
the pulses and movement.
When no qualifying offer remains, defer the hint without marking it read
or blocking other steps. Placement takes priority. The guide points to stock
on recovery without mentioning hidden actions. During placement point
to footer Auto when a fit exists. Put the bubble directly above Auto where
it clears the bonuses, otherwise alongside it on desktop. Keep the arrow
short and Auto tappable. Got it dismisses this step only. After placement
point to equipment.
Check free cells, Auto, and the next purchase. The guide may use the inactive
shop during placement. Tapping the bubble must never activate an item below
it. Neither the grid nor the offers should move when the hint changes.
Coin and life hints mark the corresponding value in the HUD. In the next
round the refresh hint marks the refresh button. Check both Close and Fight.
Dragging hides the guide until drop or cancellation. Hints opens a separate
menu. Close dismisses one step, Skip disables training and the replay setting
can restart it. Reduced motion disables the entrance animation. Check the
six fighters in home-field-tutorial-pilot.spec.js, including two bonus rows,
the narrow 320px layout and both languages.

On Home, opening a window defers the current hint until the last
page closes. After returning from challenge prep, the hint leaves Continue
reachable. In the workshop, opening the Stock menu replaces the placement bubble
with one short prompt immediately above Auto place for that item or bag.
Escape restores the step. Move returns to cell selection. A confirmed save
advances training. Suppress prompts during drag, dialogs and disabled training. See home-field-tutorial.spec.js.

**AUTO-1 · Workshop regression (2-G, 2-K)** — Corven, solo round one.
Place Hyphae Corset Lace at (0,1), refresh, buy Moss Pouch with the last
two coins. Both Auto paths activated that row at (3,0) in local tests. Its stored
1×2 dimensions give a horizontal mask at rotation zero, opening (3,0) and
(4,0). All four neighbours stayed fixed across reload. The original silent failure
did not reproduce locally. The guide did point at the grid and restored
battle advice before the waiting bag. See workshop-moss.spec.js,
workshop-auto.spec.js and backpack-interaction-adapter.test.js.
All 71 focused browser checks passed, including above-button placement at
861×774, side placement at 1024×774 and 1498×774, and touch at 320px.

**AUTO-2 · Diagnosis (2-G)** — Round loadouts do not retain each edit.
Filter `client_events` by player and run. Pair `auto_start` and `auto_result`
by `detail_json.attemptId` (also the loadout PUT request ID). Delivery is
best effort and may be out of order or incomplete. Both include round and
source (`footer` or `menu`). Start rows are [artifactId, x, y, width, height,
rotation, active]. Stock uses (−1,−1). The zero-based selected index
distinguishes duplicates (−1 if absent). At most 256 rows are sent, retaining
the selection and marking truncation. Result includes outcome, confirmed
coordinates when available and HTTP status on rejection. No raw inventory
in application logs. Startup and daily cleanup remove only these events
older than 14 days. The retention test kept 13-day records and unrelated
achievements, then removed 15-day Auto records (auto-placement-events.test.js).

Tutorial steps are scoped to their screen. Leaving preparation hides guidance
without marking it seen. Browser Back and Forward restore the unfinished step.
On Home the Arena action stays reachable. Only a working scene teaches walking.

## Roots by default · HOME_FIELD_G2=true

With no Home environment variables the first pick opens the tutorial Workshop.
Buy, place, fight, view rewards and pause round two. Check the prompt, contact,
saved round and same run after road confirmation in RU and EN at 375×667 and
1280×800 (`qa-journey.spec.js`). The legacy camera and grass fixtures exercise
the previous meadow with roots absent. Explicit false on both switches restores
the previous static Home. Forced fallback alone preserves the Roots action.

[Req 15-Y] See [the return cases](meadow-release-plan.md#returns) and roots-home.spec.js.
Choose a fighter, enter Workshop and leave before buying. The occupied run stays available.
On Home, tap the mushroom, interrupt with Menu, close it and retry. The opened cap
is visible on contact. Continue via Arena and its confirmation. Check the same run,
round, player, shop and backpack. Complete solo separately and return via recap.
The mushroom never changes the balance. Repeat with reduced motion, keyboard,
forced fallback, RU/EN and rotation. On still Home the mushroom opens directly.
For this opt-in scene replace the G5 fork and G6 ring expectations during the first hint
as described in the [transition table](meadow-release-plan.md#r0-transition).

### G4-C follow camera · [Req 15-Y1]

On a fresh interactive short clearing watch both gates come into view. After the move,
the phone shows the Arena edge. Walk left to reveal Journey, open its preview and
dismiss it. Approach Arena and go back from the road without confirming. Approach
the mushroom explicitly. Walk to the eastern bank and back. Check the same actions
by mouse at 1440×900. Repeat the visit without the overview. A reduced-motion visit
starts in play. With construction enabled, place a lantern and house, close the
editor, walk, reload and verify that both placements persist.

### G4-S signs and first wake · [Req 15-Y, 15-Y1]

On phone and desktop let the camera settle. Check the wooden Arena sign and
the localized wake instruction above the mushroom. Wait for the idle gesture.
Activate the instruction and interrupt the approach before contact. Verify that
the cap stays shut and retry. After contact, reload and check sleep marks on
the sleeping mushroom. Activate the Arena sign and back out of the road.
Walk west if needed. Activate the Journey sign and dismiss the preview.
Verify keyboard access, smaller screens and reduced motion without a gesture.

### R5 · [Req 15-Y1]

Leave Workshop with a saved round. Check the saved status. Wake the mushroom
before walking. Observe the brief response, lasting trace and delayed grass cue.
Tap grass, return via the road and resume the same run. Repeat with manual walking
first, cancellation, reduced motion and a menu interruption. Check that the burst
does not replay and guidance does not compete or obstruct the controls.
