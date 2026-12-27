# User Flows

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
| `home` | Side columns are present: `.friends-panel` and `.leaderboard-panel` visible without scroll |
| `home-field-preview` | Tile grid has 28 cells; Arena, Journey, and chibi are inside the stage and inside the mobile safe frame on mobile |
| `prep` | Cohesive two-column workspace: backpack+inventory column and shop column are side-by-side with aligned column top edges (tutorial guidance reserves space above the shop); HUD is above both columns; Ready button visible without scroll |
| `characters` | All roster cards visible in the grid without scroll |
| `auth` | All login buttons + language toggle visible without scroll (no button cut off below fold) |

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

Last verified against code: 2026-04-13.

---

## Flow A: First Launch (New Player)

```
H12 · Closed pilot and explicit local equivalent (#11)
  [Req 3-A, 12-D, 15-L] The following overrides the Classic presentation below.
  Start at / without flags in the closed build or /?field=1 in development.
  Before bootstrap the static forest, painted house and catalog never start Phaser.
  Telegram code replaces the welcome card. Cancel, Escape and browser or Telegram
  Back restore sign-in. Failed login keeps the provider actions available for retry.
  After bootstrap the normal field eligibility and Classic preference apply.
  A new player sees three steps and six portraits. Choose a fighter opens a
  preview with stats and six thumbnails. Back returns to the introduction.
  Preview does not save. Start run confirms once and immediately starts solo.
  Thalla enters the workshop with a bag, two preset items and purchase guidance.
  Other fighters show a Classic warning before confirmation. Returning players
  resume their own progress. A later switch never auto-starts another run.
  Test: PLAYWRIGHT_SPEC=home-field-entry.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h12/raw/pilot/closed-pilot-{auth,intro,pick}-{375,390,1440}-{ru,en}.png
  Recovery and tutorial: .agent/tasks/home-field-h12/raw/entry/

Step 1: Auth Screen
  Screen: auth → AuthScreen.js
  Screenshot: screenshots/01-auth-gate.png, screenshots/01-auth-gate-desktop.png
  E2E: screenshots.spec.js — auth gate screenshot + `assertImagesLoaded`
  Above the fold (mobile):
    - Navbar title "Мицелиум: автобаттлер"
    - Hero heading "Арена грибов ждёт"
    - 3 overlapping character portraits
    - Tagline + feature list (3 bullets)
    - First login button partially visible
  Desktop note: All login buttons + language toggle visible without scroll
  Sees:
    - Navbar title "Мицелиум: автобаттлер"
    - Hero heading "Арена грибов ждёт" / "The mushroom arena awaits"
    - Language toggle (RU / EN)
    - Telegram login; official Google login when configured in a regular browser
    - Google login hidden inside Telegram and when disabled
    - Browser code / dev login only in development
  Action: Click login button
  Google browser journey:
    - Google Identity Services redirects to the configured callback.
    - Valid token and CSRF create a session and return to the game.
    - New players see onboarding; returning players keep their progress.
    - Provider-load failure shows a localized error and leaves Telegram available.
  E2E: google-auth.spec.js (external GIS stub; real session/bootstrap handoff)
  Google screenshots: .agent/tasks/google-auth/raw/screenshots/google-auth-mobile.png,
    .agent/tasks/google-auth/raw/screenshots/google-auth-desktop.png (repo-relative;
    GIS button is stubbed, external Google rendering needs live verification)

Step 2: Onboarding
  Screen: onboarding → OnboardingScreen.js
  Screenshot: screenshots/onboarding-mobile.png, screenshots/onboarding-desktop.png
  E2E: coverage-gaps.spec.js — onboarding flow + dual-viewport screenshots
  Condition: No activeMushroomId in bootstrap
  Above the fold (mobile):
    - Walkthrough heading + first step description
    - Mushroom roster preview (2-3 portraits)
  Sees:
    - 3-step walkthrough (pick mushroom → build loadout → battle)
    - Mushroom roster preview
  Action: Click continue
  Expected: Navigate to characters screen

Step 3: Character Select
  Screen: characters → CharactersScreen.js
  Screenshot: screenshots/03-characters.png, screenshots/03-characters-desktop.png
  Above the fold (mobile):
    - First 2 mushroom cards in 2-column grid (portrait, name, style tag, stats)
  Desktop note: All roster cards visible in wider grid without scroll
  Sees:
    - One card per mushroom in the roster (portrait, name, style tag, HP/ATK/SPD stats)
  Action: Click a mushroom card (e.g. Thalla)
  Expected:
    - [Req 3-A] selectActiveMushroom seeds the 2-item starter preset
    - **First-pick branch (no prior activeMushroomId):** auto-start a solo
      game run and navigate directly to Flow B Step 2 (prep round 1).
      Rationale: a brand-new player should not have to discover "Start Game"
      on the home screen — picking their first mushroom IS starting the game.
    - **Re-pick branch (existing player switching mushroom):** navigate to
      home screen so the player can resume / start a run intentionally. Does
      NOT auto-start a run (that would clobber an existing active run).
```

---

## Flow B: Solo Game Run (Main Loop)

```
H23 · Current closed pilot (#11)
  Use authenticated /home without query flags. The historical development
  checkpoints below describe their original revisions. Follow Step 1 for
  today's HUD and menu. Verify the integrated journey in ui-h23/raw/gallery.html
  under .agent/tasks and the registered home-field-start-recovery,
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
  Screenshots and manifest live in .agent/tasks/field-2/raw/run-*/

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
  Switching to Classic and reopening the field in the same session also preserves the pending check.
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
  Delay the balance response until Continue starts fading out. A single tap still resumes round two.
  If Menu is open, keep it open. On close, load the unlocked map and restore focus to Menu.
  Finish a real run and review all rewards. On Home, finish walking guidance first if needed.
  Follow the steady trail or choose Place your first lantern. Pick a cell and confirm.
  Escape or Back cancels the preview. Back again returns focus to Decorate.
  Alternatively skip, or ignore the invitation and enter Arena. Continue an active run in one tap.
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
  [Req 15-B/J] Canvas edge to edge. Safe menu, RU/EN, profile and balances above,
  both labeled gates and hero in the meadow, Stats, Arena and Classic below as overlays.
  Resize, rotate, change insets and locale. Keep the canvas and position, check no scroll,
  ground coverage, walk depth, sprite bounds, gate hit areas and projected clicks.
  Test: PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-g2/raw/screenshots/{390,1440,insets}.png
  Run prior checkpoint specs in a disposable copy to preserve the original proofs.

Development checkpoint A2 (separate from the pilot below)
  Entry: authenticated /home?field=1 on Vite dev or the isolated Playwright test build.
  [Req 15-B] One resizing Phaser canvas, both localized gates and a red mushroom development marker.
  [Req 15-L] Use classic start unmounts the scene. Open meadow remounts it.
  Background pauses updates. Leaving while the lazy import is pending cancels mounting.
  Classic /home, public /home-field-preview and unauthenticated entry load no Phaser chunk.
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
  Missing selection at the Arena opens the classic roster. See Flow A for first login.
  [Req 15-F/J/M] Stats expands above the action buttons. Journey opens a localized dialog.
  Escape or Telegram Back closes the dialog first, then Stats. RU/EN preserves position.
  Test: PLAYWRIGHT_SPEC=home-field-controls.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-d/raw/screenshots/{hud,stats,journey}-{mobile,desktop}.png
  E1 interface: .agent/tasks/home-field-d/handoff.md

Development checkpoint E2a-dev (same authenticated entry as E1)
  [Req 15-A/G/I] Select Thalla. Check the lantern, idle and walk, reverse and stop.
  On the same screen, walking down, up and diagonally covers the same visible distance per second as walking sideways. A stalled frame advances at most 50 ms.
  Either reduced-motion preference freezes the sprite and skips travel animation.
  Since H2, switching to another hero stays in Classic even in the playground. Draft gait remains open in #12.
  Test: PLAYWRIGHT_SPEC=home-field-thalla.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e2a-dev/raw/screenshots/{mobile,desktop}-{idle,walk,reverse,stop}.png

Development checkpoint E2a (same entry, isolated closed-pilot art exception)
  [Req 15-A/G/I] Thalla B sheet 3 arrives with gathering spores and an Arena pulse.
  Tap during arrival to cancel it and walk immediately. Reverse behind the foreground sprout,
  face down and wait for a blink. Shadows follow the feet. Either motion preference skips
  the introduction, ambient motion, ripple and transition and snaps to reachable positions.
  [Req 15-K/L] Journey rustles after dismissal. Arena brightens on successful entry. Back from prep
  returns to one meadow with a short arrival. Classic stops all effects.
  Test: PLAYWRIGHT_SPEC=home-field-effects.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e2a/raw/screenshots/{mobile,desktop}-*.png

Development checkpoint E1 (real runs)
  Start with npm run game:start and open /home?field=1 after login and character selection.
  [Req 15-K] Walk into Arena or use the shortcut to start solo. Wait for prep.
  Back returns to the meadow. Reload and use Continue to reopen the same run.
  The field query survives local login and navigation. After a rejected start, retry. After an uncertain start, check the run before retrying.
  Tap each gate and sign repeatedly under both motion settings. Only a fresh
  backdrop gesture, close or Back dismisses a blocked entrance.
  [Req 15-N] Abandon in prep, confirm, then choose Home on the summary.
  Check the refreshed balances, spawn and restored start action.
  [Req 15-F/G] Switching via Classic cancels the walk. Journey and public preview never start runs.
  Test: PLAYWRIGHT_SPEC=home-field-playable.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e1/raw/screenshots/{mobile,desktop}-{clean,walk,resume,return}.png

Closed pilot E2b (authenticated /home, issue #11)
  Build with npm run game:build -- --mode closed-pilot. Serve tmp/closed-pilot/dist only in isolation.
  [Req 15-A/E] With HOME_FIELD_ENABLED=true and renderer phaser, Thalla B opens the field.
  No selection opens a locked Arena with a picker. Other heroes stay on Classic.
  Switch via Classic to recheck eligibility. The query alone cannot enable the pilot.
  [Req 15-L] HOME_FIELD_FORCE_FALLBACK=true wins on fresh bootstrap before import.
  Missing critical art, bad schema, failed renderer or five-second startup timeout
  restore Classic on /home. A missing prop is skipped. Ordinary builds exclude the playable scene.
  Test: PLAYWRIGHT_SPEC=home-field-recovery.spec.js npm run game:test:e2e
  Screenshots: .agent/tasks/home-field-e2b/raw/screenshots/{mobile,desktop}-{field,classic}.png
  For repeat runs preserving evidence, use .agent/tasks/home-field-e2b/isolated.sh via bash.

H2 · Field windows (#11)
  In the closed pilot use /home with the server enabled. In local development opt in at
  /home?field=1 after sign-in. Ordinary builds always use Classic.
  [Req 15-B/J/M] Menu → Journal → Overview shows the current player and statistics.
  Open Journey. Back restores focus to Journey. Switch to Awards, expand a group
  and scroll. Switch to Overview and back to Awards. Preserve the scroll position.
  Browser Back, Telegram Back, Escape, the single header action and backdrop unwind
  one level each. A reload returns to Home. Direct /profile remains standalone.
  [Req 15-G/K/L] Cancel pending paths on entry and freeze the field until final dismissal.
  Classic tears down the scene. Reopen is available only for an eligible roster.
  Test: PLAYWRIGHT_SPEC=home-field-windows.spec.js npm run game:test:e2e
  Local captures: .agent/tasks/home-field-h2/raw/windows/
  Contract and isolated reruns: .agent/tasks/home-field-h2/handoff.md

H3 · Field navigation (#11)
  [Req 15-B/J/M] On the eligible field, tap the portrait for Squad or the balances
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
  Classic uses localized roles and offers Resume even before the first battle. Reopen the field and resume the same run.
  Test: PLAYWRIGHT_SPEC=home-field-navigation.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h3/raw/navigation/{390,1440}-{ru,en}-*.png
  Isolation and pilot checks: .agent/tasks/home-field-h3/handoff.md

H7 · Book (#11)
  [Req 11-E/F, 15-B/J/K] From the eligible field choose Menu → Library or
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
  [Req 15-B/J/M] In a closed pilot open /home with Thalla. The HUD shows a cropped
  portrait, two balances, Menu and the Arena action. Open Menu by touch, then
  keyboard. Tab through Journal, Friends, Leaderboard, Shop, Library,
  Recipes, Settings, RU, EN, Classic and Close. Escape returns to Menu on the HUD.
  Notifications opens next to Menu on the meadow.
  Test: PLAYWRIGHT_SPEC=home-field-navigation.spec.js npm run game:test:e2e
  Captures and glass tokens: .agent/tasks/home-field-h3a/handoff.md

H4 · Squad and skins (#11)
  [Req 15-B/J/M, 14-F] From the meadow portrait, the check marks your current
  fighter. The gold ring tracks the preview. Compare six fighters without saving.
  Skins opens inside the same window. Only unlocked skins can be equipped, and
  equipping a skin does not select its fighter. Back cancels an unconfirmed
  preview one level at a time. Done returns unchanged. Select confirms a switch
  after the Classic warning. Wait for the save, retry failures in Squad and
  preserve the original fighter on failure. Open a purchasable skin in Shop
  with the same fighter and selection. Back restores the preview.
  Choosing Thalla again restores access to her own
  game. An existing player never starts another game by changing fighters.
  Test: PLAYWRIGHT_SPEC=home-field-squad.spec.js npm run game:test:e2e
  Captures: .agent/tasks/home-field-h4/raw/frames/ and raw/pilot/390-thalla.png

H8 · Wallet and permanent skins (#11)
  [Req 4-X/Y/Z, 14-F, 15-J] On the pilot meadow, tap either balance.
  Mycelium is fighter progress. Spore stays in the profile across runs.
  The item shop accepts only run coins. Choose a payment method and bundle
  to review the provider, amount and price. Back cancels before confirmation.
  Confirm once to request checkout. Pending or cancelled invoices do not
  grant Spore. Refresh balance reads the server, including after web checkout.
  Enter Shop from Wallet or Menu. Skins previews each fighter without selecting them. Confirm a direct
  purchase to buy and equip. With insufficient funds, keep the item and cost,
  compare bundle estimates, confirm the provider and price separately and
  return to the item. Recheck ownership and balance after uncertain responses. Equip other owned skins in Squad. Enabled packs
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

Step 1: Home Field Hub (gated by HOME_FIELD_ENABLED)
  Screen: home → HomeScreen.js → HomeField.js → mountField.js (Phaser canvas)
  Plan: docs/home-field-ingame-plan.md
  Playable controls: docs/home-field-playable-plan.md (G3), home-field-controls.spec.js and home-field-camera.spec.js
  Local captures: .agent/tasks/home-field-g3/raw/screenshots/{390,1440}.png
  Layout preview: /home-field-preview → HomeFieldPreviewScreen.js
  Layout preview screenshot: screenshots/home-field-preview/home-field-preview-mobile.png, screenshots/home-field-preview/home-field-preview-desktop.png
  Layout preview E2E: home-field-preview.spec.js — asserts 7x4 tile composition, object-layer placement, mobile safe-frame containment, and non-overlap.
  Above the fold (mobile, 390x844):
    - [Req 15-B] Walkable green field with selected mushroom chibi at lower-middle spawn
    - [Req 15-B] Arena entrance (top-right of field) with localized signpost text
    - [Req 15-B] Journey entrance (top-left of field) marked as under construction
    - Bottom panel with Squad (fighter and level), Wallet (balances) and the Arena button without a daily quota.
    - Top right holds Notifications and Menu. Return focus to the visible bell when Notifications closes.
    - Menu shows Journal, Friends, Leaderboard, Shop, Library and Recipes, with Settings, language and Classic below. Journal → Overview shows statistics and run status.
    - A selected fighter sees movement guidance until the first move. Tap the pearl below Thalla. Keep the gate captions separate at 125% and omit the first-pick prompt.
  Sees:
    - [Req 15-A] Selected mushroom chibi at spawn (idle animation)
    - [Req 15-B] Both Arena and Journey entrances visible inside mobile safe frame
    - Arena entrance art reflects state:
      - active run exists → Arena CTA reads "Continue Arena" / "Продолжить"
      - no active run → "Enter Arena" / "Войти на арену"
      - [Req 15-D] prior starts leave the gate available without a quota indicator
      - [Req 15-E] no active mushroom → desaturated + "?" + "Choose a mushroom"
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
    - [Req 1-G] Only one active run allowed; Arena CTA toggles between start/resume
    - [Req 1-H] Prior starts do not limit play
    - [Req 15-C] startGameRun('solo') called on activation, navigates to prep screen
    - [Req 15-N] After a run resolves, the user returns here, not the legacy dashboard
  Fallback:
    - [Req 15-L] If HOME_FIELD_FORCE_FALLBACK=true or hub assets fail to load, the legacy dashboard renders on the same route. The legacy composition is described under "Legacy home dashboard (fallback)" below.

Step 1a (fallback): Legacy Home Dashboard
  Screen: home → HomeScreen.js (legacy path; rendered when HOME_FIELD_ENABLED=false or HOME_FIELD_FORCE_FALLBACK=true or [Req 15-L] hub init failed)
  Above the fold (mobile):
    - Active mushroom portrait + level
    - "Начать Игру" / "Start Game" button (or "Продолжить игру" / resume if active run)
    - Spore count
    - First 1-2 game run history entries
  Desktop note: Friends list + leaderboard also visible (side columns)
  Sees:
    - Active mushroom portrait + level
    - "Начать Игру" / "Start Game" button
    - Spore count
    - Recent game run history (up to 5) — one row per run, not per battle [Req 1-A]
      Each row: player mushroom portrait, run outcome (Победа / Поражение /
      Прерван), record string ({wins}П · {losses}Пр · {rounds} р.), date.
      Click → run summary screen, which lists per-round battles each linking
      to its own replay (preserves [Req 13-B] battle-history accessibility).
    - Friends list (up to 3) + challenge buttons
    - Leaderboard (top 5)
    - Skin picker opened from "Change skin" shows direct-buy swatches, roll-only
      pack swatches, pack odds/guarantees/pity, duplicate counts for
      duplicate-enabled packs, and a Burn action only when enough spare copies
      can be exchanged.
  Action: Click "Start Game"
  Expected:
    - [Req 1-G] Only one active run allowed; button disabled if run exists
    - [Req 1-H] Prior starts do not limit play
    - startNewGameRun('solo') called
    - Navigate to prep screen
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
  Closed pilot [Req 2-A/F/H, 4-D/E/F/G/AA, 11-E/F, 15-K]:
    - From the meadow, enter Arena or resume the same run. The full-screen
      Workshop replaces the field, site header and navigation. No Phaser canvas
      remains. The Workshop and full-screen battle share the C2 cavern
      with its gate centered behind the panel. Entry and final results keep
      the forest. Classic, unsupported heroes and rollback retain the regular prep.
    - The first row shows Workshop, run coins and Menu. Round, wins and lives
      occupy the second row. The menu opens Notifications, Friends, Settings
      and End run with a penalty. Before confirming, compare run points before and after
      the penalty. Cancel keeps the run and coins and returns focus to Menu.
      Recipes and Start battle (Ready in challenges) stay at the bottom. Minimize the book
      to keep the selected recipe while editing.
    - On phones the 6×6 board has a vertical Storage strip on its right
      (Запас / Stock). Empty slots are decorative. When the strip fills,
      scroll vertically or use its arrows. Lives are shown as hearts.
      Desktop retains the horizontal Storage row and the shop on the right.
      On phones all five prices fit below their icons during first purchase.
      Role badges stay inside the top right of each item. Details expands
      names, effects and stats. Refresh shows the current price. Drag
      directly to the grid or tap to buy.
    - A tap purchase selects the new instance in Storage, even for a second
      copy of a starter item. Choose a cell or Auto place. Back to shop
      cancels placement and keeps the purchase. Select the item for the
      usual Move, Rotate, Auto place and Sell actions.
    - On phones the first training hint sits under the offers. An affordable
      artifact is highlighted. Ready remains available with a quieter outline
      until placement. Closing the hint dismisses one step, Skip ends training.
      After purchase read the hint above placement actions. Use the up arrow
      for hidden cells. Escape closes the item menu and restores the hint.
      After reload, open the purchased item in Storage and choose Move
      (Переместить) or Auto place. Skip persists. Friends and battle playback
      never share the screen with a second tutorial popup.
  Above the fold (Classic mobile):
    - Round HUD: "Раунд N" / "Round N"
    - Stats HUD: Coins C, Wins W, Lives L
    - Container zone header
    - Top portion of inventory grid (first 1-2 rows)
  Below fold on Classic mobile (scroll required):
    - Full inventory grid, shop items, Ready/Abandon buttons
  Desktop note: HUD above a cohesive two-column workspace; backpack + inventory on the left and shop on the right with aligned column top edges (tutorial guidance reserves space above the shop); Ready button visible without scroll
  Sees:
    - Round HUD: "Раунд N" / "Round N"
    - Stats HUD: Coins C, Wins W, Lives L
    - Season-rank stakes line: current run points and projected abandon result
    - [Req 2-A, 2-F] Unified grid, `BAG_COLUMNS = 6` wide — the base inventory occupies the top-left 3×3 (9 cells) and is always visible; the remaining cells are empty bag area (faint dashed borders, drop targets for bag chips). With no extra bags activated, at least 36 cells render.
    - [Req 3-A, 3-B] Round 1: 2 preset items at base-inventory (0,0) and (1,0)
    - Container zone (purchased but unplaced items)
    - [Req 4-D] Shop with 5 items + prices
    - [Req 4-G] Refresh button with cost label (1 or 2 coins)
    - During item drag, a priced sale target replaces the Workshop title. In Classic it appears to the left of the run HUD.
    - "Готов" / "Ready" button
    - "Покинуть" / "Abandon" in Menu (direct button in Classic)
  Action: Buy items from shop (click to Storage, or drag directly to Backpack), arrange on grid, click "Ready"
  Expected:
    - [Req 4-AA] A shop drag shows art under the grabbed point and a coin debit label below the target cell right corner. A valid drop buys and places in one operation; rejected/canceled drops spend nothing. Holding the finger near a viewport edge scrolls the page during drag; release stops scrolling. Reload preserves the purchased placement.
    - [Req 4-E] Coins deducted per item price on buy
    - [Req 4-F] Shop offer persists across page refresh
    - [Req 4-J] Selling same-round item returns full price
    - [Req 4-K] Selling older item returns half price
    - [Req 2-G] Buying and activating a bag runs the 2D first-fit packer: bags land alongside the base inventory in the first free cell (e.g. `(3, 0)` for a 2×1 bag), not below it, and the grid only extends downward when no alongside slot fits.
    - Tapping an item or bag in Storage or Backpack selects its exact instance and opens a single-column context menu without mutation. Move keeps it selected for a destination cell; Rotate, Auto-place, Storage and permitted priced Sell are in the menu. Outside input and Escape dismiss it.
    - Pointer drag shows the artifact or bag artwork under the grabbed point, preserves the grabbed cell, previews the whole footprint, and persists a valid drop immediately. Invalid drops leave the original placement unchanged and explain the conflicting cells.
    - [Req 2-H] Drag a bag by an empty usable cell; an occupied cell grabs its item. Tap alone does not move a bag. The starter bag is fixed. A bag label provides an accessible selection fallback even when full. Successful moves put every whole item intersecting its old mask into Storage in one save; invalid drops, no-op drops and cancellation change nothing. Preview highlights affected items and shows their count before release.
    - Idle has no action toolbar or items/bags switch. Selection opens a floating menu with consistent line icons and no Cancel button; it stays within the viewport without shifting the board. Drag hides the menu. Dragging into Storage returns an item; the sale target to the left of the compact HUD shows its refund before release. Escape or input outside the menu cancels selection.
    - A single item may span adjacent bags when every footprint cell is covered and empty.
    - Placement, rotation and removal persist across reload; failed saves roll back the client position. A stale loadout revision reloads the authoritative run and its Storage instead of overwriting another write. Existing persisted bag dimensions remain part of that revision, even when the rendered mask has a different physical orientation.
    - signalReady() called → POST /api/game-run/:id/ready
    - Navigate to replay screen (automatic)

H10 · Closed pilot Arena (#11)
  [Req 12-B, 13-B–G] Ready or a missed challenge opens the full arena.
  Read round and step above the duel. With both battle sheets available,
  two rows show portraits, nicknames (hero names when absent), roles and
  HP above the fighters. Speech points to the speaker, damage to the
  target and contributions to their owners. Otherwise both fighters use
  the portrait layout with names and HP below.
  The full scene has one row with Play/Pause, 2×, 4×, 8×, book and bag.
  The book opens Battle log. Tap damage or Block above the target, or the
  skipped fighter’s speech bubble, to open the same dialog with that exact
  event expanded. No result button appears at start, step changes or end.
  Expand one row at a time.
  The bag opens a read-only grid. Switch between the two portraits to
  compare equipment. Both dialogs pause the replay without moving the arena. Close, Escape or Back returns focus to the invoker.
  If a seek removed the opener, focus the new result or the book without scrolling.
  Resume explicitly. Touch, Enter and Space activate the focused button.
  In the portrait fallback the current event still toggles playback.
  Seeking shows the recorded outcome immediately without repeating the hit.
  Resuming starts a full interval at the chosen speed. At 2× follow the
  wind-up, contact, guard or recoil and return. A full block has no injury
  reaction. The number appears at contact. Above the action, the counter caption names the owner, item and target.
  At 4× the lunge is shorter. At effective 8× or faster
  only the current hit remains. The log retains every event.
  Use the seek action in an expanded row to jump to a recorded event.
  After completion the log is read-only. Collapse the result to inspect it.
  The current run shows a collapsible reward dialog and Continue over the stopped battle.
  Standalone links offer Home. An unavailable entry offers Retry and Home.
  Field Journal keeps its own viewer and Back stack (Flow E).
  E2E: home-field-arena.spec.js, home-field-journal.spec.js
  Captures: .agent/tasks/home-field-h10/raw/{pilot,arena}/

Step 3: Battle Replay (Classic, auto-shown after ready)
  Screen: replay → ReplayScreen.js
  Screenshot: screenshots/run/solo-04-round-replay.png
  Condition: Post-Ready lands directly on the replay screen. Navigated by
  useGameRun.signalReady (solo) or useSSE.round_result handler (challenge).
  This is the PRIMARY post-battle screen — the player sees the battle
  play out, then a rewards card appears inline when the replay finishes.
  There is NO intermediate round-result screen.
  Above the fold (mobile):
    - Battle stage (two fighter cards with portraits, names, HP bars)
    - Speed controls (▶ ▶▶ ▶▶▶)
  Below fold on mobile (scroll required):
    - Combat event log entries
    - Inline rewards card (appears when replay finishes, in-run only)
    - Continue/Home button (appears after replay finishes)
  Desktop note: Battle stage + rewards card + button visible without scroll
  Sees (while replay plays):
    - Two fighter cards (left = player, right = opponent)
    - Each card: mushroom portrait, name, HP bar (current / max)
    - Side-anchored combat feedback: acting portrait lunge, target hit/block/stun feedback, lore artifact effect labels, and damage/status labels on the affected portrait rather than detached center text.
    - Active speech bubble is anchored inside the speaking fighter's portrait and reads as character speech, not a detached caption. It must not cover or crowd the configured face/head band or the name overlay; preferred placement is near the head with visible breathing room between the head and bubble tail. Above-head placement is allowed when that portrait has clear space above the character.
    - [Req 7-C] Ghost opponent has its own character preset + bought items
    - Replay speed controls (▶ ▶▶ ▶▶▶)
    - Step-by-step combat log (scrollable, clickable entries)
    - [Req 6-I] Combat fully server-resolved, replay is read-only
  Sees (when replay finishes, in-run only — data-testid="replay-rewards"):
    - Round outcome heading (Victory / Defeat) — pops in first
    - [Req 9-A] Per-round reward breakdown (spore + mycelium) — fades up next, staggered
    - [Req 10-A] Solo: rating delta from this round — last item in the stat row
    - [Req 14-E] Rank progress block (data-testid="replay-rank") — appears
      after the stats. Shows the active mushroom's tier badge, level number,
      and a progress bar that animates from `progressBefore.current` toward
      `progressAfter.current` (per [Req 14-E]).
    - [Req 14-E] Level-up flash (data-testid="level-up-toast") when
      `levelAfter > levelBefore`: bar fills to 100%, flashes "Level N!",
      then resets and refills toward the new level's progress.
    - [Req 14-E] Tier-change toast (data-testid="tier-change-toast") when
      `progressBefore.tier !== progressAfter.tier` — shows the new tier badge.
    - Running totals (wins, lives, coins) are intentionally NOT shown on
      this card — they appear on the next prep HUD right after Continue.
  Sees (when abandoning from prep):
    - [Req 1-F] A confirmation dialog explains the season-rank penalty
    - Cancel closes the dialog and keeps the player on prep
    - Confirm ends the run and opens the runComplete recap with the penalty visible
  Action: Watch replay auto-play (or adjust speed / click log)
  Expected:
    - [Req 13-C] Replay matches the last battle of the active run:
      button shows "Продолжить" / "Continue" → continueToNextRound()
    - [Req 13-C] Replay matches the last battle of the finished run:
      button still shows "Продолжить" / "Continue" → routes to runComplete via
      onReplayFinish (single label covers both mid-run and final-battle cases)
    - [Req 13-D] Standalone replay, including while preparing a different run (Flow E):
      button shows "Домой" / "Home", no rewards card, preserve the current offer
    - Bubble-review evidence includes both a cast-wide screenshot and deterministic per-character screenshots for every portrait variant, with JSON sidecars. Reviewers should inspect the per-character crops when tuning portrait/bubble config.
  Action: Click "Continue" or "Home"
  Expected:
    - Mid-run: continueToNextRound() called → next round prep
    - [Req 11-E] If the completed round produced artifact fusions, the next prep entry shows the fusion reveal first and blocks prep edits until it completes.
    - Run ended: navigate to runComplete
    - Standalone: navigate back to home

Closed pilot · H11 · Flow B and Flow C
  On the last battle of the current run, the stopped arena stays behind a
  single reward dialog. Back, Escape and Telegram Back collapse it. Open the
  log, then use Show result to return. Battle Summary expands inside the
  dialog. The solo level meter uses the live response when available.
  Continue once to the workshop (fusion before tutorial), or to the actual
  /run-complete/:gameRunId screen after the final round. Reload in the same
  tab can recover that final replay before Continue. Standalone history has
  no continuation or awards. Journal Back keeps its record and scroll.
  The pilot recap leads with outcome, mycelium, spores and rank progress.
  The upper corners follow the results panel in all three outcomes and when
  reading details (14-I). Mushroom Edge is the default. Bootstrap restores an
  eligible saved profile choice across fighters and devices. On failure show
  Mushroom Edge then plain trim. Keep the controls and disclosure available,
  leave the saved choice alone and retry the artwork on re-entry. Returning to
  Classic removes the frame. Signing out discards the profile. In the live shop A and B remain preview-only. See .agent/tasks/home-field-h18-3/raw/gallery.html.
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

Step 4: Run Complete (run ended, Classic layout)
  Screen: runComplete → RunCompleteScreen.js
  Screenshot: screenshots/run/solo-09-run-complete.png
  Condition: run status = 'completed' or 'abandoned'
  Above the fold (mobile + desktop):
    - Verdict, season rank, final stats, and primary reward context are visible
    - Extra achievements may extend the card; vertical page scroll is allowed
  Sees:
    - Lore-styled verdict heading and end reason for max_losses, max_rounds, or abandon
    - [Req 1-E] End reason matches: max_losses (0 lives) or max_rounds (9 rounds)
    - Final stats: total wins, rounds completed, losses, win rate
    - [Req 9-E/F] Season rank card: Bronze / Silver / Gold / Diamond, rank points, peak rank, progress toward next rank
    - Season rule hint: first 7 wins count for rank; season rewards use peak rank
    - Season progress fill animates; when the run crosses a season rank upward, the season card performs a short level-up emphasis animation; when penalties drop the rank, the card uses a subdued penalty state
    - [Req 9-B] Completion bonus (if any) based on total wins — spore + mycelium
    - Last battle summary with outcome and reward text when lastRound data exists
    - [Req 9-G] Lore achievements earned this run, including general and character-specific entries when criteria match
    - Achievement entries render as compact cards, not full-width rows, even when only one achievement appears
    - Newly earned achievements reveal one by one and show a "New" marker; matched achievements already owned from older runs show an earned marker
    - If no achievements match, a quiet empty achievement state appears instead of a blank gap
    - The recap reveals in order: verdict first, season meter, rewards/survival, achievements, then the "Домой" / "Home" button settles in
    - "Домой" / "Home" button
  Action: Click "Home"
  Expected:
    - state.gameRun cleared to null
    - Navigate to home screen — player sees updated mushroom progression,
      spore total, season rank/progress, recent achievements, and run-history entry for the just-completed run
```

```
Step 5: Achievement Journal
  Screen: profile → ProfileScreen.js
  Shared link (Classic and pilot, signed in):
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
  Action: Open from nav profile item or home season card journal link
  Expected:
    - Uses server-persisted `bootstrap.season.achievements`
    - Does not fabricate earned state from client-only recap data
    - Home season card can open this screen through the achievement journal link
    - Mobile layout remains a single readable column with no horizontal scroll
```

```
Step 6: Fusion Recipes
  Screen: recipes → RecipesScreen.js
  Screenshot: screenshots/02c-recipes.png, screenshots/02c-recipes-desktop.png
  E2E: fusion-ui.spec.js — sidebar recipe navigation; screenshots.spec.js — dual-viewport recipes capture
  Above the fold (mobile):
    - Recipes heading
    - First fusion recipe card
    - Ingredient artifact visuals and fusion-only result visual
  Sees:
    - [Req 11-F] All recipes from `app/shared/artifact-fusions.js`
    - Ingredient names
    - Result name, localized description, and visible stats
  Action: Open from sidebar Recipes item
  Expected:
    - Menu closes and routes to `recipes`
    - Recipe cards render without broken artifact visuals or horizontal overflow
```

**Flow B summary** (canonical post-2026-04-14):
```
home → start game → prep round 1 → ready → replay (autoplay) →
  ↳ replay finishes → rewards and Continue →
  ↳ continue → prep round 2 → ready → replay → ... →
  ↳ run complete (max losses or max rounds) → home

Ready opens playback. When the battle ends, rewards appear inline in Classic
or in the pilot dialog over the arena. A single Continue button advances
to the next prep round or routes to runComplete (via onReplayFinish)
when the run ended.
```

---

## Flow C: Challenge Mode

In the closed pilot open Menu → Friends, Leaderboard or Notifications.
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
    - Pending challenge banner with Accept / Decline buttons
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
  Same as Flow B Step 3 (replay autoplay + inline rewards card), except:
    - [Req 8-D] If one player hits 5 losses, the other wins
    - [Req 8-E] Rating updated once at run end (batch Elo), not per round
    - [Req 9-C] Winner receives +10 spore, +5 mycelium bonus
    - Both players are navigated to the replay screen simultaneously by
      the useSSE.round_result handler (the server pushes the event to
      both connected clients once both players have signaled ready).
```

---

## Flow D: Legacy Single Battle (DEPRECATED)

**Status:** **DEPRECATED — UNREACHABLE FROM UI as of 2026-04-12.** All entry
points have been removed:
- The character-select screen no longer routes to `artifacts` (it auto-starts
  a game run on first pick, see Flow A Step 3).
- The navbar `artifacts` button has been removed.
- `ResultsScreen.js` was already orphaned (zero `goTo('results')` callers; the
  legacy replay-finish path has long routed to `home` instead).

The legacy code (`ArtifactsScreen.js`, `BattlePrepScreen.js`,
`ResultsScreen.js`, `POST /api/battles`, `saveArtifactLoadout`, the
`player_artifact_loadouts` table, and the `battleRewardTable` for `[Req 9-D]`)
remains in the repo for one more cycle so the deletion can land as a single
focused PR with the migration. Schedule it as a follow-up — see gap analysis
item #16.

If a tool or test still reaches the `artifacts` screen, that's a bug, not
intended behavior.

```
Step 1: Home Screen
  Action: Select mushroom → navigate to artifacts screen

Step 2: Artifacts Screen (Legacy Shop)
  Screen: artifacts → ArtifactsScreen.js
  Screenshot: screenshots/04-artifacts.png
  Above the fold (mobile):
    - Coin budget display (5 coins)
    - Container header + items
    - Top of inventory grid (1-2 rows)
  Below fold on mobile (scroll required):
    - Full grid, shop section, Save button
  Desktop note: Inventory + shop visible side-by-side; Save button visible
  Sees:
    - 5-coin budget display
    - Container + inventory grid
    - Legacy shop (reroll costs from budget, not round income)
    - "Сохранить" / "Save" button
  Action: Arrange loadout, click "Save"
  Expected: Navigate to battle prep

Step 3: Battle Prep
  Screen: battle → BattlePrepScreen.js
  Screenshot: screenshots/05-battle-prep.png
  Above the fold (mobile + desktop):
    - Mushroom portrait + name + stats
    - Loadout grid with stat totals
    - "Start Battle" button visible
    - Compact screen; no scroll needed on either viewport
  Sees:
    - Active mushroom portrait + stats
    - Current loadout grid with stat totals
    - "Начать битву" / "Start Battle" button
  Action: Click "Start Battle"
  Expected:
    - POST /api/battles → ghost or real opponent matched
    - Navigate to replay screen

Step 4: Legacy Replay
  Screen: replay → ReplayScreen.js
  Sees: Same as Flow B Step 3
  Action: Watch to end, click "Home"
  Expected: Navigate to results screen

Step 5: Legacy Results
  Screen: results → ResultsScreen.js
  Screenshot: screenshots/07-results.png
  Above the fold (mobile):
    - Two fighter outcome cards (names, outcome tags)
    - Fighter portraits partially visible
  Below fold on mobile (scroll required):
    - Full stats, reward details, Home button
  Desktop note: Both cards + rewards + Home button visible without scroll
  Sees:
    - Two fighter cards with outcome
    - [Req 9-D] Legacy rewards: win +10 spore / +100 mycelium
    - Speech bubble from winner
    - "Домой" / "Home" button
  Action: Click "Home" → navigate to home
```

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
      missed battleId is loaded and the player lands on the replay
      screen with the rewards card already visible.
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

In the closed pilot Menu → Settings opens above the paused field.
Language, replay tutorial, reduced motion, battle speed and mobile controls
remain reachable on the short sheet. Save posts settings without a bootstrap
refresh. Changing language saves only language. Back discards an unsaved
battle speed even after changing language. Failed saves preserve the draft
and offer retry. Mobile controls are device-local. A scheduled tutorial waits until prep. Back restores menu focus.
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
  Expected: Settings persisted, refreshBootstrap called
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
| `onboarding` | OnboardingScreen.js | First login (no mushroom) |
| `home` | HomeScreen.js | Login, run complete, character re-pick |
| `characters` | CharactersScreen.js | Onboarding, home |
| `prep` | PrepScreen.js | First-pick auto-start, continue round, resume |
| `replay` | ReplayScreen.js | Post-Ready (primary post-battle screen; autoplays then shows inline rewards card), history entry click, reconnection |
| `runComplete` | RunCompleteScreen.js | Run ends (any reason) |
| `history` | (inline main.js) | Home |
| `friends` | FriendsScreen.js | Home |
| `leaderboard` | LeaderboardScreen.js | Home |
| `settings` | SettingsScreen.js | Menu |
| `supportAdmin` | SupportAdminScreen.js | `/support-admin` internal route |
| `wiki` | WikiScreen.js | Menu |
| `wiki-detail` | WikiDetailScreen.js | Wiki entry click |
| `recipes` | RecipesScreen.js | Menu |
| ~~`artifacts`~~ | ~~ArtifactsScreen.js~~ | **DEPRECATED — no entry points (Flow D)** |
| ~~`battle`~~ | ~~BattlePrepScreen.js~~ | **DEPRECATED — no entry points (Flow D)** |
| ~~`results`~~ | ~~ResultsScreen.js~~ | **DEPRECATED — no entry points (Flow D)** |
| ~~`roundResult`~~ | ~~RoundResultScreen.js~~ | **DELETED 2026-04-14 — rewards card now rendered inline on the replay screen** |

Preparation tutorial guidance appears in the right workspace column above the shop,
with a stacked layout on mobile. A warm tinted background, accent border and
left accent stripe distinguish guidance from gameplay panels. It must reserve space instead of overlapping
shop cards. Dismiss, skip, purchases and placement continue advancing the tutorial.

On the pilot field, opening a window defers the current hint until the last
page closes. After returning from challenge prep, the hint leaves Continue
reachable. In the workshop, opening the item menu defers the placement hint.
Escape restores the same step. Auto-place advances it. See home-field-tutorial.spec.js.

First-run Home guidance asks the player to choose a character and start a battle.
It appears below the roster panel and its Start Game button and completes on entering preparation. Tutorial steps
are scoped to their screen: leaving preparation hides its guidance without
marking it seen; browser Back/Forward restores the same unfinished step.

On mobile, floating social shortcuts are hidden while Home tutorial guidance is
visible so they cannot cover its heading; normal shortcut behavior resumes when
the guidance is dismissed.
