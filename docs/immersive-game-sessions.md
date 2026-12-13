# Mushroom Battles · Immersive game screens

2026-12-13 · [Issue #11](https://github.com/MicrowaveDev/mushroom-master/issues/11) · [Home field baseline](home-field-sessions.md) · [G7](../.agent/tasks/home-field-g7/verdict.json)

## Delivery

The player should be able to manage their squad, read a recipe, prepare a backpack and watch a fight without landing on the old website between actions. Short activities open above their source. Preparation and battle own the full viewport. Keep the field, workshop and arena visually related without running multiple games.

Run one **new local Codex project chat per row**, in order. The coordinator sends the exact base, prior handoff and scope, monitors until review, checks the reviewed hashes, commits and pushes the accepted files and updates this ledger. One writer. Return corrections to that owner. Reviewers are read-only subagents. Never merge PRs. Follow the repo core-first rule and public APIs. If shared changes are necessary, review, verify and publish core before Mushroom, then update the hub pointer. Keep forest art, scene policy and product composition local.

| ID | Needs | Deliverable | Status |
|---|---|---|---|
| H1 | G7 local | Visual directions | PASS |
| H2 | H1 | Window shell | PASS |
| H3 | H2 | Field navigation | PASS |
| H3-icons | H3, H3a layout draft | Painted menu bitmaps | PASS |
| H3a | H3-icons | Forest glass art direction and live menu | PASS |
| H4 | H3a | Squad and skins | PASS |
| H5 | H4 | Journal | PASS |
| H6 | H5 | Community and preferences | PASS |
| H7 | H6 | Library and recipes | PASS |
| H8 | H7 | Shop and wallet | PASS |
| H9 | H8 | Workshop | PASS |
| H10 | H9 | Battle and replay | PASS |
| H11 | H10 | Rewards and recap | READY |
| H12 | H11 | Entry and first pick | PENDING |
| H13 | H12 | Integrated QA | PENDING |

## Shared acceptance

- Read [requirements](game-requirements.md), [design](design-requirements.md), [flows](user-flows.md) and the local UI workflow. Keep the new presentation limited to closed-pilot builds and explicit local development/test equivalents. Exercise the actual pilot without query flags. Preserve the ordinary build, Classic, forced rollback, unsupported hero fallback, existing direct links and admin/dev tools. No public switch, deployment, live purchases or messages. Keep #12 and the existing Thalla B3 approval boundary. Reuse approved assets. Do not change run, economy, inventory, authentication or entitlement rules.
- Follow [independent proof review](home-field-sessions.md#review) in .agent/tasks/home-field-hN/ (lowercase actual ID). Freeze spec.md with numbered checks before edits. Capture fresh before/after evidence using disposable isolated SQLite and staged test output, preserving prior evidence. Provide evidence.md, evidence.json, raw/reviewed.sha256 relative to Mushroom root including source and checks, handoff.md, and verdict.json with independent AC findings. Review exact bytes again after fixes. Reconcile superseded checks against their historical revision. Keep bulky outputs local. On CHANGES or BLOCKED record problems.md, remedy and repeat before the next dependent row.
- For UI use RU/EN, 390×844 touch and 1440×900 desktop captures plus 375×667 checks, Telegram insets, keyboard focus order, reduced motion, viewport resize, no horizontal overflow or obstruction. Use native accessible controls, clear focus, comfortable hit areas, internal scrolling for long lists, one visible close action, consistent Escape, browser and Telegram Back. Avoid multiple stacked windows. Verify loading, absent data and retry paths as applicable. Use current screenshots with JSON, not archive assumptions. Run game:test, game:build, closed-pilot build and relevant game:test:e2e cases for code, with suite registration and flow docs as needed. H1 is a prototype review only.
- PASS applies to local acceptance only. Physical Telegram, real payment providers, the five-newcomer study and the daily-limit decision remain separate before expansion. No simulated users reported as people.

## Acceptance by session

1. **H1 · Visual directions.** Create three distinct comparable browser prototypes for squad over the real meadow, workshop and combat, each on mobile and desktop. Use the real UI language and existing portraits, icons and inventory. Compare hierarchy, density, contrast, art, controls and implementation cost. Hand off tokens, geometry, transitions and recommended direction. Default to cozy woodland, parchment, restrained wood trim and one gold action if supported by results.
2. **H2 · Window shell.** Demonstrate a real menu and profile journey. One accessible Vue surface, small desktop panel or mobile sheet, large content mode, detail stack inside. Preserve origin, selected tab, scroll, field position and focus. Stop field input, pending walk, portal activation and animation while covered. Close once via Back/Escape, handle refresh and cold links without assuming a live field. Check ten open/close cycles, no scene duplication, focus escape or stuck pause.
3. **H3 · Field navigation.** Portrait → squad, balances → wallet, menu → journal, friends, ranking, notifications, library, recipes, settings and Classic. Use existing functional views until their redesign. No inert placeholders. Check all entries, close/return and language change without walking or resetting the field.
   - **H3-icons · Player art feedback.** Before finishing H3a, replace provisional vector menu illustrations with original painted PNGs via the same built-in imagegen workflow and real references as the artifact set. Generate only missing artwork. Review silhouettes, alpha edges and materials next to in-game items at actual sizes. UI symbols stay separate from inventory data. Asset-only acceptance uses visual and technical proof. H3a integrates and verifies runtime.
   - **H3a · Revised visual direction from player feedback.** The opaque cream menu feels unfinished. Compare live menu compositions over the meadow including translucent forest glass. Implement the strongest design for the field controls, menu and shared window frame. Use recognisable illustrated symbols, balanced hierarchy, expressive color and restrained highlights. No arbitrary primary link, no generic button grid or unused header space. Preserve accessibility and navigation, test contrast on bright portals, narrow screens, touch and keyboard focus, fallback without blur, reduced motion and performance. Supply tokens, state examples and live screenshots for H4–H12. This direction supersedes the H1 wood palette, keeping its usable layouts.
4. **H4 · Squad.** Current selection, hero gallery, stats, owned skins, switch and equip using live state. Preserve first-pick semantics. Explain unsupported heroes before switching. Check reselect, cancel, locked items, hero-specific run and Classic recovery. Never show Thalla for a different hero.
   - **H4 visual revision after independent critique.** Replace the legacy cream grid with one stable hero portrait on its own opaque ivory background over the forest glass, aligned readable localized parameters and a row of six face thumbnails. Show equipped versus preview states. No forced save on preview. Keep primary action visible on 375×667, 390×844 and desktop. Verify hidden underlying HUD, opaque portrait even without blur and fixed action placement across all six. Reuse that portrait treatment in subsequent screens.
5. **H5 · Journal.** Overview, season, achievements and history with progressive disclosure. Drill into a run, round and replay. Return to the same selection and scroll. Verify empty and long histories, award states, no duplicate claims. Preserve summary links.
6. **H6 · Community.** Friends and ranking tabs, player row, pending invitations and notifications, settings including language and motion. Verify isolated challenge accept/decline, disabled states, save/reload and Back. No real invites. Reuse existing panels, retain challenge sync.
7. **H7 · Book.** Library and recipes with search, filters, detail and component availability. Desktop split view, mobile single page. Open from field and preparation. Keep bag, shop, selection, filters and scroll on return. Check recipe chains, long text and missing entries.
8. **H8 · Shop.** Separate permanent purchases and temporary run coins. Show bundles, skins, price, provider, confirmation and status. Exercise mocked success, cancellation, unavailable provider, rejected and pending payments, deduplication and restored balance. Preserve ownership, pack and roll flows and provider contracts.
9. **H9 · Workshop.** Full-screen woodland workbench. Compact round, coins, wins and lives. Focus on backpack, storage and offers. Make Ready reachable without initial scroll, distinct from penalized abandon. Test touch and pointer drag, rotation, bag masks, buy, reroll, fuse, tutorial, book, reload, challenge and resume. No field behind active run.
10. **H10 · Battle.** Dedicated arena with two readable portraits, HP, effects and speed controls in first viewport. No social buttons over fighters. Details, bags and log on demand. Verify pause, skip and speeds where supported, completion, reduced motion, reconnect, replay from history and no duplicate continuation.
11. **H11 · Rewards.** Present round outcome above stopped arena and final summary with rewards, rank and achievements. Support empty and multiple awards, reduced motion, reload, challenge, play again, next round and Home. Show each transition once, refresh balances and restore correct Home. No accidental new run.
12. **H12 · Entry.** Lightweight woodland welcome, authentication and first pick. No Phaser before authentication. Preserve browser, Telegram and reconnect flows, introductory tutorial and automatic first run exactly once. Check failed login, retry and returning player. Explain the next action before selection.
13. **H13 · QA.** Verify full closed and ordinary builds and asset validators, unit, complete browser suite and opt-ins. Trace first pick → workshop → battle → results → Home, field → all panels → back, history replay, unsupported hero, fresh deep links and forced rollback. Compare G7 cold/warm timings, 30s rendering, ten returns, resizing, memory, listeners, texture disposal and request counts. Include final screenshots, artifact digest, device handoff and open risks. Return defects to owners and retest exact fixed build.

## Cross-stage tests from plan review

- H2 defines a shared presentation policy for all surfaces. Exercise normal build, disabled, forced, unsupported, empty selection and eligible. Before bootstrap use a static entry theme only in an opted-in build with a safe default. H3 opens squad and wallet through public components without forcing Classic. Add missing reusable extension points in core first. H4 and H12 count exactly one start on first pick and zero on reselect.
- H5, H10 and H11 distinguish Back (restore filters, selected record and scroll) from explicit Home after a standalone replay. Only an active run shows round rewards inside the finished replay. Keep current event visible with expanded log optional. Verify HP, text and speech per §13-B–G.
- H7 verifies the book from existing prep. H9 reruns the same test from the workshop. Collapse, close and Back leave inventory, offers, coins and readiness unchanged with no repeat mutation.
- H13 checks one live field, zero in workshop or Classic and no accumulation of listeners or textures over ten returns. For shared work follow vendor/backpack-game-core/docs/architecture-routing.md, check core before staging its pointer, then run Mushroom parity.

## Record

- Plan review · h_review requested four clarifications, incorporated above before H1.
- Plan recheck · PASS · h_review verified all four changes.
- H1 · PASS · [evidence](../.agent/tasks/home-field-h1/evidence.md) · [independent verdict](../.agent/tasks/home-field-h1/verdict.json). Wood selected. 233 hashes, AC1–AC9 including standalone workshop and fight. [Tokens and screen layouts](../.agent/tasks/home-field-h1/handoff.md).
- H2 · PASS · [evidence](../.agent/tasks/home-field-h2/evidence.md) · [independent verdict](../.agent/tasks/home-field-h2/verdict.json). Core 881407d, 124 hashes, 522 core, 675 game and 73 browser checks. [Window contract](../.agent/tasks/home-field-h2/handoff.md).
- H3 · PASS · [evidence](../.agent/tasks/home-field-h3/evidence.md) · [independent verdict](../.agent/tasks/home-field-h3/verdict.json). Core 319c45d. 258 hashes, 526 core, 675 game and 83 browser checks. [Navigation handoff](../.agent/tasks/home-field-h3/handoff.md).
- H3-icons · PASS · [evidence](../.agent/tasks/home-field-h3-icons/evidence.md) · [independent verdict](../.agent/tasks/home-field-h3-icons/verdict.json). Five original painted menu icons reviewed against four artifact references at actual sizes. 32 local hashes. [Art handoff](../.agent/tasks/home-field-h3-icons/handoff.md).
- H3a · PASS · [evidence](../.agent/tasks/home-field-h3a/evidence.md) · [independent verdict](../.agent/tasks/home-field-h3a/verdict.json). Forest glass supersedes wood for presentation. 889 hashes, 675 unit and 46 browser scenarios, navigation separately 5/5. [Tokens and implementation](../.agent/tasks/home-field-h3a/handoff.md).
- H4 · PASS · [evidence](../.agent/tasks/home-field-h4/evidence.md) · [independent verdict](../.agent/tasks/home-field-h4/verdict.json). Independent roster critique incorporated. Checked 613 hashes, including 23 opening frames. Final animation covered by H4 and navigation rerun. [Roster contract](../.agent/tasks/home-field-h4/handoff.md).
- H5 · PASS · [evidence](../.agent/tasks/home-field-h5/evidence.md) · [independent verdict](../.agent/tasks/home-field-h5/verdict.json). Core d226439. 475 hashes, journal 4/4, field 46/46 and Classic 30/30. History uses the last ten bootstrap entries. [Replay contract](../.agent/tasks/home-field-h5/handoff.md).
- H6 · PASS · [evidence](../.agent/tasks/home-field-h6/evidence.md) · [independent verdict](../.agent/tasks/home-field-h6/verdict.json). Core aab1671. 386 hashes, 529 core, 675 game, 74 browser checks. [Community handoff](../.agent/tasks/home-field-h6/handoff.md).
- H7 · PASS · [evidence](../.agent/tasks/home-field-h7/evidence.md) · [independent verdict](../.agent/tasks/home-field-h7/verdict.json). Core 4a70f67. 318 hashes, 531 core, 675 game and 56 browser checks. [Repeat in H9](../.agent/tasks/home-field-h7/handoff.md), including disabled ingredient affordance.
- H8 · PASS · [evidence](../.agent/tasks/home-field-h8/evidence.md) · [independent verdict](../.agent/tasks/home-field-h8/verdict.json). 295 hashes, 675 game and 35 browser checks. Provider responses simulated. [Wallet handoff](../.agent/tasks/home-field-h8/handoff.md).
- H9 · PASS · [evidence](../.agent/tasks/home-field-h9/evidence.md) · [independent verdict](../.agent/tasks/home-field-h9/verdict.json). 332 hashes, 675 game and 76 browser checks. Ready clear on all three viewports, book and drag rerun. [Workshop handoff](../.agent/tasks/home-field-h9/handoff.md).
- H10 · PASS · [evidence](../.agent/tasks/home-field-h10/evidence.md) · [independent verdict](../.agent/tasks/home-field-h10/verdict.json). 292 hashes, 675 unit and 50 browser checks. Verified 15 portrait variants. [Arena handoff](../.agent/tasks/home-field-h10/handoff.md).
