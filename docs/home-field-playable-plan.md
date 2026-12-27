# Mushroom Battles · Home Field playable launch plan

**Client integration update.** [RELEASE](arena-plan.md#release--действующая-очередь) tracks six approved defaults in the ordinary build behind the disabled server switch. References below to Thalla alone describe closed B3. Device checks and the public rollout decision remain separate.

## Source of truth

Request (2026-12-12) — review previous attempts with a subagent, decide what to reuse or retire and how to build an attractive, animated 2D home where the player walks on grass and enters portals. Record the plan and have a subagent review it.

- **Requested** — a playable first impression, movement, portal interactions and a technology recommendation.
- **Retained from the [original brief](home-field-ingame-plan.md)** — selected chibi, Arena starts or resumes the existing game, Journey is under construction, mobile Telegram and desktop support.
- **Success** — on opening Home, an eligible player sees the selected hero and both exits, can interrupt the entrance animation, walk, reach either gate and start or resume exactly once. Classic Home remains accessible even if the scene fails.
- **Assumptions to validate** — Thalla first, closed test environment, illustrated foliage over tiled grass and a compact HUD. A playable second mode needs a separate product decision. The camera crop, final art scale and engine version need device evidence.
- **Out of scope** — implementing the game in this planning change, new combat rules, saved world positions, mass roster generation and deleting the classic dashboard.

**Contents** · [Baseline](#baseline) · [Experience](#experience) · [Technology](#technology) · [Delivery](#delivery) · [Release checks](#release-checks) · [Record](#record)

## Baseline

This plan sets the next implementation order. Existing ADRs, asset contracts and approval rules remain in force until explicitly revised.

| Finding at `9b16f31` | Action |
|---|---|
| [HomeScreen](../web/src/pages/HomeScreen.js) wraps the shared dashboard. [Preview](../web/src/pages/HomeFieldPreviewScreen.js) is a public static layout lab. | Keep the lab for art review. Build the playable pilot inside authenticated Home. Never connect the public preview to real runs. |
| [Map](../app/shared/home-field/home-field-map.json) has a 1792 × 1024 world, spawn, layers, six blockers and two hotspots. Portal art centers are at x=612/1180, hit regions center on 512/1280 and overlap the solid bases. | Preserve world units. Align art, solids and interaction zones together. Add a reachable approach point in front of each gate. |
| [Registry](../app/shared/home-field/home-field-assets.json) has 12 approved environment assets, 21 awaiting review and six placeholders. No approved playable hero. | Reuse grass, seven props and two gates. Leave old paths, edges and unfinished effects out of the runtime manifest. Preserve source history and validators. |
| [Thalla queue](../app/shared/home-field/home-field-generation-queue.json) is blocked. The public sheet is rejected. | Use a clearly marked development stand-in only. Keep the [character approval process](home-field-chibi-candidate-contract.md) separate from movement development. Do not rerun rejected sources. Built-in `image_gen` has standing permission for fresh local candidates. Use the queue’s portrait-guided recovery before preflight. |
| [Server config](../app/server/services/home-field-config.js) reaches bootstrap. The client still mounts classic Home. | Wire the switches on the client. Check asset cache invalidation when replacing PNGs under unchanged names. |

## Experience

The meadow opens with Journey on the left, warm Arena on the right and the hero in a clear foreground lane. Frame the sides with mushrooms and foliage, add contact shadows and keep text localized in the UI. Let the grass vary in tone. Use quiet 256 × 256 repeatable grass cells, with separate object and effect layers for the painterly forest. Keep gates, landmarks and shadows out of the grass.

- **Arrival** — reveal the meadow, gather spores around the hero, settle the cap, then pulse Arena once. Aim for 1.6 seconds total after scene readiness. First input cancels the intro. Shorten repeat visits and skip motion for reduced-motion users.
- **Movement** — tap or click a destination, hold to steer, or use arrows/WASD. Show a ripple. A new command cancels the old route and any pending entry. Use a small navigation grid derived from expanded blockers and smooth waypoints. Keep feet grounded and sort by foot Y. Animate four directions, idle breathing, blinks and cap bounce.
- **Gates** — target the approach point on portal tap. Place the approach point inside the reachable part of the trigger. Crossing into Arena on foot and the DOM action share one idempotent activation. Walking nearby previews the action. Enter activates the focused control. Journey rustles and explains its status without creating a run. Arena highlights, transitions on success and restores control on failure.
- **Interface** — show active hero, balances and current run. Keep a direct accessible Start/Resume action and keyboard-focusable portal controls. Offer classic Home immediately for roster, friends, challenges, wallet and other tools while drawers are being evaluated. Preserve incoming links and existing dialogs.
- **Atmosphere** — animate a few grass clumps, sporadic motes and portal light. Keep the walking lane quiet. Optional audio respects mute and starts only after interaction.

## Technology

Use Vue for application state, accessible controls and navigation. Lazy-load Phaser for one scene, input, cameras, sprites and effects. Keep route planning and gate state transitions pure and unit-testable. Phaser avoids building a scene lifecycle and camera system around PixiJS. Vue remains responsible for all game-service calls.

[ADR 0001](adr/0001-home-field-renderer.md) pins Phaser 3.88.x and specifies MultiAtlas. Start there. A separate optional [Phaser 4](https://phaser.io/download/stable) comparison can use the same devices and scene after A1. It does not block the 3.88.x pilot. Record compressed size, time to input, frame timing, renderer fallback and teardown. A change requires a follow-up ADR before adoption. Revisit the choice above 1.2 MB gzip per the ADR.

Use one world-to-screen transform for drawing, pointer inversion and DOM overlays. Fit the two entrances and spawn inside the usable viewport after Telegram insets and HUD. Crop decorative margins first. If portrait readability fails, test a narrower layout with its own matching blockers and anchors. Never copy the preview's mobile CSS offsets into gameplay.

Stage A must resolve the [old camera formula](home-field-ingame-plan.md#camera-math) before B and C. At 390 × 844 its cover zoom of 1.055 exposes about 370 world units across, less than the 568 between gate centers. Start with `min(usableWidth / boundsWidth, usableHeight / boundsHeight)` for the union of both visible gate sprites, labels and hero with padding. Center on those bounds, allow decorative fill outside the playable area and avoid the old minimum zoom if it clips content. Verify legibility and pointer round trips at both required sizes. Record the chosen bounds and camera policy in the original contract before freezing interfaces.

## Delivery

Use the [agent session guide](home-field-sessions.md) for individual assignments, mandatory independent reviews and live status. A splits into A1 and A2, E2 into E2a and E2b.

The coordinator freezes interfaces, integrates changes, records evidence here and owns final handoff. Each worker edits only its named scope and returns findings for the coordinator to record. Serialize edits to shared files. After A, B, C and D are independent. Schedule one dedicated implementation chat at a time on the shared checkout. Reserve subagents for review. E1 joins B and D without waiting for C. E2 needs E1 and C. F follows E2.

| Stage and inputs | Owner and write scope | Output and verification |
|---|---|---|
| A · ADR, map, existing Vue shell | Runtime owner · package files, camera contract, `web/src/home-field/`, development mount in `web/src/pages/HomeScreen.js` | Authenticated development playground with lazy loading, resize, pause and teardown. Compare devices and verify a second visit creates exactly one canvas. Freeze camera, input and gate event interfaces. |
| B · A interfaces, existing map | Movement owner · `web/src/home-field/navigation/`, map JSON, map validator and focused navigation tests | Walkable stand-in, collisions, approach points, debug geometry and both gate intents. Test spawn to both gates, blocked taps, cancellation and camera round trips. Re-run map validation. |
| C · A framing, approved environment, [style references](home-field-chibi-style-reference.md) | Art owner · local candidates in `.agent/home-field-workspace/` only | Use selected B with handheld lantern. Skip new concepts and verify the still at 76, 80 and 92 CSS px on mobile and on desktop, then review motion independently. Approve silhouette in context before producing all frames. Verify loops, consistent feet and no sliding. Follow queue recovery and obtain visual approval before promotion. |
| D · A event interface and existing Home actions | UI owner · `web/src/home-field/ui/`, `web/src/i18n.js`, focused UI tests | HUD, accessible shortcuts, classic switch and gate adapter with mocked events. Verify keyboard, disabled states, translations, errors and duplicate activation. |
| E1 · B and D | Coordinator · Home mount, app wiring and scene controller | Walk the stand-in to Arena on a development account. Verify one real start, resume, Journey and a return to Home. Keep production disabled. |
| E2 · C and E1 | Coordinator · scene animations, effects, approved registry and public assets, atlas build and Home eligibility | Implement arrival, directional idle/walk, shadows, gate effects, ambient loops and reduced motion. Connect selected hero. Promote only approved assets. Verify production validation, cache refresh, build and fallback. While C is pending, allow only development and the exact closed pilot exception below. |
| F · E2 build | QA owner · `tests/game/home-field-*.spec.js` and designated screenshot evidence | Execute release checks and capture mobile and desktop evidence. Coordinator reviews results, enables the closed pilot and records rollback test before expansion. |

Rough effort for one hero is 10–18 working days across prototype (1–2), composition (2–3), character (2–5), effects (2–3), integration (2–3) and QA (1–2). Re-estimate after A and the first visual review. Art approval delays and the remaining roster are excluded.

## Release checks

Before implementation read [game requirements §15](game-requirements.md#15-home-field-hub) and [design requirements §11](design-requirements.md#11-home-field-chibi-requirements). They govern behavior and art. Prefix tests with the relevant requirement ID, for example `[Req 15-B]`.

1. **Eligibility and recovery (15-A, E, L)** — the enabled flag is global. Pilot only in a closed environment, with production disabled. Before import check forced fallback first, then enabled, supported renderer and selected hero approval. An unapproved selected hero uses classic Home during the pilot. With no selection show the hub with locked Arena and a picker action. Recheck on roster changes. Verify both eligible and ineligible accounts and rollback after fresh bootstrap.
   - On schema, atlas, critical art (hero, base grass or gate), renderer failure after Canvas fallback, forced rollback or a 5-second startup timeout, discard late callbacks, destroy partial scenes and restore classic Home on the same route. Log `home_field_fallback` with the original reason taxonomy. Keep classic working through at least one release after general availability.
   - Skip failed decorative assets and log `home_field_asset_failed` with ID and path. Test missing decoration separately from missing gate.
2. **Run safety (15-C–H, K, M–N)** — freeze the hero ID for an interaction. Cancel on hero change. Resolve the selected hero's active run again at entry. Restore it to `state.gameRun` before resume or emit `start-run` with `solo` when eligible. Drop duplicate taps, keypresses and simultaneous collision events while starting. Test rejection and retry. On collision clear target and face the closest cardinal direction.
   - **Unlimited starts** — §1-H and §15-D permit start and resume regardless of prior starts. Verify both Arena actions and friend challenges without a quota indicator.
   - Journey opens a localized modal without a backend call. Telegram Back closes it before drawers and hides otherwise. No MainButton. On resolution or abandonment refresh bootstrap, restore spawn and verify balances, roster and limit.
3. **Visual evidence (15-B, I–J, O–X)** — at 390 × 844 and 1440 × 900 verify both entrances and hero inside the safe frame without scrolling. Capture entrance, idle, walking behind a prop, both interactions, return and fallback. Review actual images and a movement recording. Check rotation and live language change without scene recreation or lost position. Either reduced-motion setting freezes ambient loops at their still frames and teleports to valid destinations without camera lerp.
   - C uses `.agent/home-field-workspace/candidates/.../latest/` and candidate routing. Keep 64px frames, four directions, two idle and six walk columns, with a separate shadow. For new terrain check connectors and 3 × 3 repeatability. Review isolated assets, contact sheets and combined clean preview at both sizes. Bind explicit human approval to the exact candidate root, checksums and evidence before E2. Regeneration invalidates approval.
4. **Device budget** — test Telegram iOS and Android plus desktop. Measure cold and warm loads, a 30-second walk and ten Home round trips. Target 60 FPS on reference devices and 30 FPS on a lower-end phone. Record device, viewport, frame times and memory trend. Check slow network, background/resume and missing WebGL.
5. **Regression** — run `npm run game:home-field:validate -- --production`, `npm run game:build`, `npm run game:test` and `npm run game:test:e2e`. Test rollback with `HOME_FIELD_FORCE_FALLBACK=true`. Hold expansion on broken runs, inaccessible controls or repeated scene leaks.

## Record

- 2026-12-12 · Planning only. Production validation passed for the 12 active environment assets. Runtime, performance and final art remain unverified.
- For each implementation stage append status, files, evidence, decision, unresolved risks and backlog. Revisit [scale](home-field-scale-contract.md) before changing frame dimensions. Defer full roster, skeletal animation experiments and a playable Journey until the first hero passes.
- 2026-12-12 · Independent review incorporated. Corrected camera assumptions, restricted the pilot to a closed environment, separated E1 from art approval and specified timeout, decoration failure and daily-limit handling. The field versus classic resume discrepancy remains open for product review.

- 2026-12-13 · E2a passed. The user approved [Thalla B sheet 3](home-field-closed-pilot.json) only for the isolated build via `npm run game:build -- --mode closed-pilot`. This exception to C applies to E2 and F for this hash only. Keep ordinary builds and public rollout disabled for this candidate. See the [handoff](../.agent/tasks/home-field-e2a/handoff.md).

- 2026-12-13 · E2b and A1-fix passed. [F recheck](../.agent/tasks/home-field-f-recheck/evidence.md) passed local QA on `0e88141` including rollback. Hold pilot sign-off until physical Telegram iOS and Android results receive independent review. Keep the daily-limit decision open for general rollout.

### Open animation backlog

- [#12 · Thalla’s walk](https://github.com/MicrowaveDev/mushroom-master/issues/12) — keep the latest B sheet (attempt 3 on 6825060) for the development meadow. The user deferred the gait defect on 2026-12-13. Check both profiles, rear foot contacts, free-arm counter-swing and lantern clearance on the [motion viewer](../.agent/tasks/home-field-c/stride-6825060/motion.html) at 76, 80 and 92 CSS px. Preserve the two-pixel idle dip. Independent review of the replacement and human approval are still required for production.

## Immersive Home

Next iteration · [Immersive game screens H1–H13](immersive-game-sessions.md)

2026-12-13 · Starting point [F local QA](../.agent/tasks/home-field-f-recheck/verdict.json) on 0e88141. The scene covers about 40% of each target screen. Make the world the primary interface. Follow [session order and independent review](home-field-sessions.md) for G1 through G7. Each owner passes the reviewed revision, commands, screenshots with sidecars and unresolved issues to the next. Preserve historical evidence in isolated test copies. Use Phaser and Vue with the existing closed pilot exception only. Preserve Classic, run safety, language, reduced motion and fallback. Keep #12 open.

1. **G1 · Concepts.** Build three comparable compositions using the actual art at 390 × 844 and 1440 × 900. Compare minimal, fantasy RPG and cozy forest. Check first action, character and gate readability, contrast, control clearance and production feasibility. Hand off a chosen layout with coordinates and design tokens. Default to cozy forest with minimal controls if checks support it.
2. **G2 · Full viewport.** Fill the available viewport on field Home only. Establish a safe overlay layer for existing controls. Compose portrait and landscape separately with walkable depth, matching blockers, gate targets and pointer projection. Test both gates, resize, rotation, Telegram insets, small screens and no scroll. No stretched art or exposed world edges.
3. **G3 · Floating controls.** Replace the page header and lower card on the field. Keep compact avatar, level, balances, menu and quick battle action without a daily quota. Statistics via profile, language and Classic via menu, Journey marked soon. Verify locks, resume, no selection, focus, Back, localization and that interacting with controls never steers the hero.
4. **G4 · First movement.** Show localized touch or keyboard guidance with a marker on reachable grass away from gates. Keep first input live, dismiss on actual movement and remember success per player. Check blocked input, return, account switch, both motion preferences, no accidental battle and no hint without a hero.
5. **G5 · Forest and paths.** Use approved art, layered edges, softer ground variation, subtle paths and ambient detail. Leave the walkable center legible. Compare both orientations in motion and still. Verify visual boundaries, collision alignment, no new unapproved assets and no hidden controls.
6. **G6 · Interaction audit.** Test the complete first visit and return on both sizes, keyboard, touch, narrow and rotated screens, RU/EN, reduced motion and accessible navigation. Capture the first five seconds, find friction and retest corrections. Provide a separate moderated test protocol for five new players. Target four moving unaided within five seconds of the prompt without unintended battle. Report real participants separately. Automated trials cannot validate that human target.
7. **G7 · Regression and performance.** Repeat F local gates on the integrated build including both validations, builds, unit and full E2E, recovery, network, cold/warm loads, 30-second walks, ten returns, memory, retained listeners and textures. Compare with F and recheck any regressions after fixes. Record measured results and hand off device checks against the new digest.

Local completion does not approve release. Physical Telegram iOS and Android checks and the novice study remain separate before expansion. Keep the public flag off.

### Local outcome

2026-12-13 · G1–G7 passed independent local review. G5a corrected sideways foliage after player feedback. The [tested build](../.agent/tasks/home-field-g7/raw/build.sha256) uses product revision `cbf720c`. See [G7 results](../.agent/tasks/home-field-g7/evidence.md) and [hardware handoff](../.agent/tasks/home-field-g7/handoff.md). Paired local medians increased by about 49 ms cold and 64 ms warm. Profile readiness and live texture memory on Telegram devices before expanding. The [novice study](../.agent/tasks/home-field-g6/novices.md) is still pending. No public rollout.

## Personal meadow

Proposed follow-up · [Личная поляна](home-base-plan.md) covers a wider walkable area, building placement after the first mycelium reward and later purchases with spores. This is a plan for the closed pilot. The current game does not yet include construction.
