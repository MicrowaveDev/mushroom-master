# Home Field · Agent sessions

Для новых прогонов действует [регламент хранения доказательств](evidence-retention-plan.md#operating-procedure).
Старые пути raw обозначают имена кадров. Ищите новые пары в
`.agent/cache/runs/<id>/raw/` по manifest.json. Закрепляйте эталоны и открытые регрессии.
История решений не заменяет независимую проверку текущих файлов и повтор после исправлений.

## Source of truth

The user wants separate agent sessions, concrete completion criteria and independent subagent review of every result. This is the execution companion to the [playable launch plan](home-field-playable-plan.md). Its scope, release checks and open daily-limit decision still apply. A session is complete only when the checks below pass and an independent reviewer accepts the exact result. Track delivery in [issue #11](https://github.com/MicrowaveDev/mushroom-master/issues/11) and the ledger below.

**Contents** · [Handoff](#handoff) · [Review](#review) · [Sessions](#sessions) · [Record](#record)

## Handoff

Starting with A2, the coordinator opens a **new Codex project chat per stage** on the shared local checkout. Implementation stays with that chat. Subagents are read-only reviewers only. A1 was already assigned when this workflow changed. Keep follow-up fixes in the owning chat. A replacement chat must resume from the last verified record and inspect existing work before editing.

The coordinator monitors the active chat through review, resolves cross-stage blockers, verifies the reviewed files and owns publication. One writer at a time on this checkout. Do not start a dependent chat without the recorded PASS and any required human sign-off. On BLOCKED, hand off an independent ready stage if possible. Keep chat links in the coordinating conversation and use portable Git revisions and evidence paths in the repo.

Send the prompt below with the stage ID, base SHA, prerequisite verdicts, entry command, known limitations and outstanding decisions.

> В mushroom-master выполни только сессию <ID> из docs/home-field-sessions.md по связанному плану. Проверь входные условия и предыдущие отчёты. Реализуй задание, выполни проверки, передай фактический результат независимому сабагенту по разделу Review. Исправь замечания и повтори ревью. Верни координатору статус, список файлов с контрольными суммами, путь к доказательствам, матрицу ревью, инструкции запуска, риски и следующие доступные этапы. Журнал, коммит и публикацию выполняет координатор. Остановись. Не запускай следующий этап автоматически.

| ID | Required PASS records | Result | Status |
|---|---|---|---|
| A1 | None | Scene lifecycle | PASS |
| A2 | A1 | Camera and input contract | PASS |
| B | A2 | Walkable field | PASS |
| CS | A2, CR | Shared field style and selected references | PASS |
| C | A2, CS | Thalla candidate evidence | DEFERRED AC6 · [#12](https://github.com/MicrowaveDev/mushroom-master/issues/12) |
| D | A2 | Accessible Home controls | PASS |
| E1 | B, D | Playable development build | PASS |
| E2a-dev | E1, user-selected C draft | Thalla on the development meadow | PASS |
| E2a | E1, E2a-dev, [closed pilot exception](home-field-closed-pilot.json) | Animated scene | PASS |
| E2b | E2a | Pilot eligibility and recovery | PASS |
| A1-fix | F findings at 514b2db | Scene teardown and duplicate loading | PASS |
| F | E2b, A1-fix | Closed pilot QA decision | BLOCKED |
| G1 | F recheck local QA | Concept comparison | PASS |
| G2 | G1 | Full viewport and camera | PASS |
| G3 | G2 | Floating controls | PASS |
| G4 | G3 | First movement | PASS |
| G5 | G4 | Forest and paths | PASS |
| G6 | G5 | Interaction audit | PASS |
| G5a | G6, player feedback | Upright side foliage | PASS |
| G7 | G6, G5a | Performance and regression | PASS |

Follow [G1–G7 acceptance checks](home-field-playable-plan.md#immersive-home). Each PASS applies to the local scope only.

Start from the hub with `npm run task:context -- mushroom-master`. In Mushroom read the linked plan, [game requirements §15](game-requirements.md#15-home-field-hub), [design §11](design-requirements.md#11-home-field-chibi-requirements) and [user flows](user-flows.md) before UI work. Use [script aliases](../app/scripts/README.md). Check prerequisites against the current checkout and evidence, not status alone. Missing or invalidated prerequisites block only dependent work. A changed interface or artifact reopens affected checks and reviews.

B, C and D can proceed independently after A2. E1 can proceed while C is blocked. Serialize edits in the same checkout, including shared tests, scripts, flow docs, this ledger and pushes to main. The coordinator integrates and publishes, and records any necessary shared flow or suite registration updates. Use separate test filenames per session under `tests/game/`. No edits to nested core or production switches. New scope requires an explicit handoff.

## Review

Use the [repository proof loop](../AGENTS.md#repo-local-proof-loop) for every session. Alongside its product scope each owner maintains `.agent/tasks/home-field-<lowercase-id>/` (e.g. `home-field-e2a`). Resume in that same directory.

1. Before implementation freeze `spec.md` with the request, scope, constraints, non-goals, assumptions and checks. Assign stable AC1, AC2, … to each independently testable Done condition, review challenge and applicable shared check.
2. After implementation capture fresh results in the isolated run and summarize per AC in `evidence.md` and `evidence.json`. Use PASS, FAIL or UNKNOWN with commands, paths and the reviewed revision. Include screenshot regeneration commands and sidecars. Keep candidate originals in their designated workspace and record hashes. Exclude credentials and private account data.
3. The independent reviewer verifies current files and reruns safe checks where practical. The coordinator saves the returned AC → evidence → finding matrix and overall review decision in `verdict.json` and links it in the ledger. FAIL maps to CHANGES, missing proof to BLOCKED. For any non-PASS write `problems.md` with reproduction, expected and actual behavior, affected files and smallest repair per AC. Refresh proof after fixes and repeat independent review.

Every owner runs the session checks first. For code, run `npm run game:test` and `npm run game:build`. For changed UI run relevant Playwright flows via `npm run game:test:e2e`, with fresh 390 × 844 and 1440 × 900 captures and executable visibility, reachability and non-overlap assertions. Prefix tests with matching requirement IDs. C uses candidate evidence instead of runtime build checks. Record command results, including skipped or unavailable checks. Keep test accounts isolated.

Before publishing, spawn a separate read-only reviewer for **this session**, including when the output is only art or QA. Supply the following prompt with actual values.

> Проверь только результат сессии <ID> по docs/home-field-sessions.md, связанному плану и требованиям. База <SHA>, результат <commit или список файлов и контрольные суммы>, доказательства <пути>. Можно читать относящиеся к этапу исходники, diff, тесты и артефакты. По возможности повтори безопасные проверки без записи. Ничего не меняй, не публикуй, не генерируй ассеты. Сверь каждый критерий с фактическим результатом, проверь негативный сценарий этапа. Для скриншотов открой сначала JSON, затем PNG обоих размеров. Для движения просмотри запись или последовательность кадров. Верни PASS, CHANGES или BLOCKED, таблицу «критерий / доказательство / результат», замечания с приоритетом, файлом и строкой или кадром, способом воспроизведения и ожидаемым поведением. Заверши после проверки всех критериев.

- **PASS** requires evidence for every mandatory check and no unresolved correctness, regression or scope issues. Record optional improvements separately. Never substitute author self-review for the subagent.
- **CHANGES** returns to the same owner. Verify findings, fix, rerun affected checks, send the new revision back for review and record the outcome. A changed deliverable invalidates the earlier verdict.
- **BLOCKED** covers missing input, reviewer, device, proof or capability. Record precisely what is missing and the next recovery step. Do not publish incomplete work as accepted. Art review never grants human approval.
- Coordinator verifies the final file hashes against the reviewed revision, follows repo commit/push rules and updates [Record](#record). A documentation-only ledger entry is outside the reviewed payload.

## Sessions

### A1 — Scene lifecycle

- **Inputs and edits** — [ADR 0001](adr/0001-home-field-renderer.md), Vue Home and bootstrap. Own package files, development mount in `web/src/pages/HomeScreen.js`, runtime shell in `web/src/home-field/` and lifecycle tests.
- **Done** — lazy Phaser 3.88.x on authenticated development Home only. Classic and public preview load no engine chunk. Resize preserves one canvas. Background pauses, return resumes. Three mount/unmount cycles leave zero canvases and no live scene callbacks after each exit. Compare mobile and desktop gzip size, ready time, frame timing, renderer fallback and teardown. Keep any Phaser 4 comparison isolated and document the ADR decision before switching.
- **Review challenge** — navigate away while import is pending. A late completion must never attach a canvas.

### A2 — Camera and event interfaces

- **Inputs and edits** — A1, [map](../app/shared/home-field/home-field-map.json), approved art. Own camera, input conversion, event contracts, camera tests and [camera notes](home-field-ingame-plan.md#camera-math).
- **Done** — show both gates and stand-in inside the usable safe frame at both sizes and 1280 × 800 with no scrolling. Project sprites, DOM targets and debug bounds from one transform. Automated world → screen → world error at spawn and both gates ≤1 world pixel before and after rotation. Publish typed or documented gate, cancellation, locale and lifecycle events with payloads and ownership.
- **Review challenge** — reproduce the old portrait crop, then verify both label boxes and tappable areas remain aligned after resize.

### B — Movement and interaction

- **Inputs and edits** — A2 and existing map. Own navigation module, map, validator and movement tests. Use development art only.
- **Done** — tap, hold, mouse and keyboard reach both gate approaches from spawn without crossing solids. Align both hotspots to visible gates. Debug view shows foot position, trigger and blocker geometry. Collision clears target and updates facing. A new target cancels pending entry. Emit one intent per entry, no server calls. Run `npm run game:home-field:validate -- --production` and save route traces.
- **Review challenge** — tap behind an obstacle, redirect mid-walk, then remain inside a trigger for multiple frames. Verify zero stale or repeated entries.

### CS — Field chibi style

- **Inputs and edits** — CR portrait rules, the user's [selected B with lantern](reference/home-field/thalla-young-concepts/B.png), the [style standard](home-field-chibi-style-reference.md), role-specific prompts, queue and tests.
- **Done** — preserve the five reference PNGs with checksums. Both commands use the same style for all six field heroes and require the hero portrait first. Thalla receives B second. The other five receive A for proportions only. C illustrates expression.
- **Review challenge** — missing or substituted references must fail. Check the actual prompt for each hero and ensure the lantern stays specific to Thalla.

### C — Thalla proof

- **Inputs and edits** — A2, CS, [candidate contract](home-field-chibi-candidate-contract.md) and positive references. Only queue-designated local workspace files under `.agent/home-field-workspace/`. Start with `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` and follow its recovery instructions. No public files or approvals.
- **Done** — fresh permitted source, passing mandatory queue checks, 512 × 256 sheet with four directional rows of eight 64px frames, two idle and six walk frames each. Supply source and candidate hashes, alpha and palette reports, contact sheet, composed previews and motion evidence. Verify identity, grounded feet, actual alternating steps and separate shadow. Record the actual queue verdict. A rejected or exhausted source blocks C.
- **Review challenge** — compare raw, repaired and field-scale art with the game portrait and selected B. Check the lantern in the same hand throughout, at 76, 80 and 92 CSS px. Reject mechanical passes with weak identity or fake walking. PASS means ready for human review only. If B or any later change alters composition, invalidate C’s affected proof and any human approval. Regenerate combined previews, repeat independent review and obtain renewed human approval of those exact images before E2a.

### D — Controls and gate adapter

- **Inputs and edits** — A2 events and existing Home actions. Own `web/src/home-field/ui/`, translations and isolated UI tests. Use mocked events.
- **Done** — hero nameplate, level, balances, daily limit, drawer, run state, keyboard controls, direct Start/Resume and classic switch are reachable. Test active run, no selection → picker, limit → explanation with neither action, starting → suppress repeats, rejection → retry. Journey opens localized modal without a request. Back closes modal before drawer. Live locale change preserves scene and position.
- **Review challenge** — combine Enter and a gate event on the same tick. Verify exactly one action and no action for an ineligible hero. Keep classic resume behavior unchanged.

### E1 — Playable development build

- **Inputs and edits** — B and D, authenticated development account. Coordinator owns Home wiring, scene controller, integration flows and tests. A stand-in is allowed here.
- **Done** — walk from spawn into Arena, start one real solo run, return and resume that same run without creating another. Exercise direct shortcut, rejected request and retry. Resolve or abandon, then verify refreshed bootstrap, balances and spawn. Capture network counts and both viewport journeys. No production exposure.
- **Review challenge** — switch heroes mid-route and attempt Journey. Neither action may start a stale run. Confirm public preview cannot mutate gameplay.

### E2a-dev — Temporary Thalla on the development meadow

- **Inputs and edits** — user decision on 2026-12-13. For the authenticated development field only, use [sheet 3](../.agent/tasks/home-field-c/stride-6825060/thalla.png) with SHA-256 `4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5`. This exception permits the preview while AC6 remains open. Keep the [independent review](../.agent/tasks/home-field-c/stride-6825060/verdict.json) unchanged. No further generation for this task.
- **Done** — Thalla shows the chosen lantern sprite, facing, idle and walk at about 80 CSS px, anchored at the feet. Verify on mobile and desktop. Other heroes keep the previous marker. Preserve input, portals, reduced motion, classic Home and production exclusion.
- **Review challenge** — switch heroes, redirect, stop and resume. Check for stale sprites, incorrect direction, displaced feet or retriggered runs. Evaluate integration separately from [the deferred gait issue](https://github.com/MicrowaveDev/mushroom-master/issues/12). This preview does not unlock production promotion.

### E2a — Approved art and animation

- **Inputs and edits** — E1, C and explicit human approval tied to exact evidence. Own approved registry, review manifest, public assets, atlas build, scene animations and motion tests.
- **Done** — match hashes before promotion. Validate production scope including the selected hero. Demonstrate interruptible arrival, four-way walk, blink, idle, shadow, depth behind props, ripple, gate pulse, particles and transition. Verify both reduced-motion sources independently freeze ambient loops and teleport to valid targets. Supply combined clean scenes and timed movement evidence.
- **Review challenge** — interrupt arrival immediately, reverse direction behind foliage and return from battle. Check for lost input, foot sliding, stale atlas frames and duplicate effects.

### E2b — Eligibility and recovery

- **Inputs and edits** — E2a and bootstrap flags. Own client eligibility, loader, cache version integration, fallback events and fault-injection tests.
- **Done** — demonstrate the full [release matrix](home-field-playable-plan.md#release-checks) for enabled, disabled, forced, unsupported, unapproved, no selection and hero switch. Simulate schema, atlas, gate, hero and renderer failure, missing decoration and late load. Verify same-route classic recovery by five seconds, correct event reasons, preserved controls and cache refresh when PNG bytes change.
- **Review challenge** — resolve a timed-out import after fallback. Confirm no second mount. A missing decorative prop must log once and leave the field usable.

### F — Closed pilot QA

- **Inputs and edits** — E2b build SHA. Own regression specs and QA evidence only. Coordinator uses a closed test environment with global production flag unchanged.
- **Done** — run the full release commands in the linked plan and exercise forced rollback on fresh bootstrap. Attach iOS Telegram, Android Telegram and desktop results with actual device, cold/warm readiness, 30-second walk frame timing, ten round trips and memory trend. Report 60/30 FPS targets versus measured results. Separate emulation from hardware. Record failed cases and retest on the corrected build.
- **Review challenge** — reconcile request counts, screenshots, traces and rollback with the exact build. Missing device evidence blocks sign-off. Broken runs, inaccessible controls or leaks require fixes and repeat review. PASS covers the closed pilot only.

## Record

Coordinator updates the row above and appends one entry per attempt. Mark a dependent row READY only when its inputs are present. Store local evidence with immutable paths or hashes and identify where it can be retrieved. Ignored candidates do not travel with Git. Recheck availability and hashes in the receiving session.

```text
ID / date / owner / status / prerequisite revisions
Base SHA / reviewed files and hashes or commit / changed scope
Commands, counts, relevant requirement IDs and evidence paths
Reviewer / verdict / criterion results / findings → fixes → recheck
Human approval reference and candidate hashes where applicable
Remaining risks / blocked reason and recovery / next eligible IDs
```

- 2026-12-12 · A1 began at `e2db7e6`. From A2 each implementation has a dedicated project chat, with independent reviewer subagents.
- A1 · PASS · lifecycle / review_a1 · [evidence](../.agent/tasks/home-field-a1/evidence.md) · [independent verdict](../.agent/tasks/home-field-a1/verdict.json). All seven criteria passed at base `e2db7e6` plus reviewed hashes. 666 unit, 6 browser tests, build passed. Check Phaser global visibility listeners on devices in F. Next A2.
- A2 · PASS · [evidence](../.agent/tasks/home-field-a2/evidence.md) · [independent verdict](../.agent/tasks/home-field-a2/verdict.json). All 5 checks passed on ef1cee9 plus reviewed files. 666 unit, 8 browser tests, build and asset validation passed. Maximum coordinate error 0.000028 world pixels. B, C and D ready.
- B · PASS · [evidence](../.agent/tasks/home-field-b/evidence.md) · [independent verdict](../.agent/tasks/home-field-b/verdict.json). 670 unit and 12 browser tests, build and validation passed. Fixed trigger-corner entry and rechecked. D next. E1 waits for D.
- D · PASS · [evidence](../.agent/tasks/home-field-d/evidence.md) · [independent verdict](../.agent/tasks/home-field-d/verdict.json). 8 criteria passed. 670 unit and 19 browser tests, 7 control rechecks, build passed. E1 must replace the mocked run actions.
- E1 · PASS · [evidence](../.agent/tasks/home-field-e1/evidence.md) · [independent verdict](../.agent/tasks/home-field-e1/verdict.json). 8 criteria passed. 670 unit, 25 regression and 4 integration browser tests, build passed. One real start and resume of the same run in isolated SQLite. E2a requires C and explicit human approval.
- C · BLOCKED · [evidence](../.agent/tasks/home-field-c/evidence.md) · [independent verdict](../.agent/tasks/home-field-c/verdict.json). AC1, AC2 and AC8 verified. AC3–AC7 pending. No eligible source in 43 supplied PNGs, blocked proxy has 31 significant colors against 20 allowed. See [recovery steps](../.agent/tasks/home-field-c/problems.md). No public art changed. Resume C with a fresh authored sheet or an approved method change before E2a.
- CG · PASS · [generation policy evidence](../.agent/tasks/home-field-cg/evidence.md) · [independent verdict](../.agent/tasks/home-field-cg/verdict.json). All 18 hashes verified, 66 CLI and 670 game tests passed. Built-in generation of new local Home Field candidates has standing authorization. Resume C with the current queue and a fresh text-only sheet. The previous palette rejection and separate human promotion gate still apply.
- C · PAUSED at f652d9d · [draft handoff](../.agent/tasks/home-field-c/handoff-cg.md). Three local 8×4 sources captured, hashes verified. Stopped before preflight at the user's request for a simpler mobile silhouette. Compare three static designs at actual on-screen size before resuming the sheet. Concept choice does not approve final art. No candidate was promoted.
- CR · PASS · [evidence](../.agent/tasks/home-field-cr/evidence.md) · [independent verdict](../.agent/tasks/home-field-cr/verdict.json). All 23 reviewed hashes match. Build, both CLI checks and 671 tests passed on rerun. Inspect and attach the canonical portrait first. Thalla may use the June 26 sheet second for style and proportions only. The mobile comparisons remain exploratory. The wide robe and hidden legs in the first compact concept obscure the body silhouette. C remains paused before final art selection.
- CS · PASS · [evidence](../.agent/tasks/home-field-cs/evidence.md) · [independent verdict](../.agent/tasks/home-field-cs/verdict.json). Verified 29 hashes, 672 game tests, 27 focused checks, build and both commands. The user selected B with a handheld lantern. This supersedes CG text-only generation and the CR June reference. Resume C directly from the selected still. Approval of the animated sheet remains separate.
- 2026-12-13 · C · BLOCKED · [review](../.agent/tasks/home-field-c/verdict.json) · [motion viewer](../.agent/tasks/home-field-c/cs-b/motion.html) · [reproduction](../.agent/tasks/home-field-c/problems.md). Nine grouped attempts using the portrait and selected B. Candidate 5 retained the left-hand lantern and passed all six technical checks. Independent review failed AC6 on both profile walks and right idle. The extra attempts still repeat the leading foot. Keep this candidate out of public assets. Resume with a new grouped sheet proving alternate support, arm counter-swing and idle motion before E2a. Local initial captures remain under raw/screenshots/cs-b-initial.
- 2026-12-13 · C · User retained [Thalla B, sheet 3](../.agent/tasks/home-field-c/stride-6825060/motion.html) for now. Verified all 193 hashes. The 2 px idle dip is fixed. [Backlog #12](https://github.com/MicrowaveDev/mushroom-master/issues/12) tracks alternating foot contact, visibility under the lantern, weight transfer, arm swing and repeat review. Only E2a-dev may use this exact draft pending AC6.
- 2026-12-13 · E2a-dev · PASS · [evidence](../.agent/tasks/home-field-e2a-dev/evidence.md) · [independent review](../.agent/tasks/home-field-e2a-dev/verdict.json). 107 hashes verified. The exact Thalla B draft is available on authenticated development Home with `?field=1`. 672 unit, 30 regression and 5 new browser checks passed. The production build excludes the draft. Gait remains deferred in [#12](https://github.com/MicrowaveDev/mushroom-master/issues/12).
- E2a · PASS · [evidence](../.agent/tasks/home-field-e2a/evidence.md) · [independent verdict](../.agent/tasks/home-field-e2a/verdict.json). 2026-12-13 · User approved B sheet 3 (4a55ad50…) for the closed pilot only. This exception supersedes the C prerequisite for that build only. C AC6 stays deferred in #12. Verified 159 hashes, 672 unit and 43 browser tests, isolated atlas, both builds and cancellation on navigation.
- E2b · PASS · [evidence](../.agent/tasks/home-field-e2b/evidence.md) · [independent verdict](../.agent/tasks/home-field-e2b/verdict.json). Verified 56 files, 673 unit and 62 focused browser checks, both builds, real pilot with isolated SQLite, forced rollback, late loads and cache refresh. [F handoff](../.agent/tasks/home-field-e2b/handoff.md).
- F · CHANGES at `514b2db` · [evidence](../.agent/tasks/home-field-f/evidence.md) · [review](../.agent/tasks/home-field-f/verdict.json). Verified 301 hashes. Fix retained Phaser callbacks and investigate repeated loads after abandonment. Repeat F on the corrected build. Physical Telegram checks remain blocked.
- A1-fix · PASS · [evidence](../.agent/tasks/home-field-a1-fix/evidence.md) · [independent verdict](../.agent/tasks/home-field-a1-fix/verdict.json). Verified 60 hashes, 673 unit and 31 focused Playwright checks. One live game on Home, zero retained after Classic in both profiles. Final return loads 14 paths once. Repeat F with [updated probes](../.agent/tasks/home-field-a1-fix/handoff.md).
- F recheck · BLOCKED only on physical Telegram AC7 and AC8 · [QA PASS](../.agent/tasks/home-field-f-recheck/evidence.md) · [review](../.agent/tasks/home-field-f-recheck/verdict.json) · [handoff](../.agent/tasks/home-field-f-recheck/handoff.md). Verified 265 hashes and 691 build files on `0e88141`. 673 unit, 117 default browser tests plus the separately enabled candidate test passed. Across 120 returns no retained Phaser games or duplicate resource sets after the fix. Complete the [device form](../.agent/tasks/home-field-f-recheck/device-form.md) for iOS and Android in an authorized closed Telegram environment before sign-off. Keep #11 open.
- G1 · PASS · [evidence](../.agent/tasks/home-field-g1/evidence.md) · [independent verdict](../.agent/tasks/home-field-g1/verdict.json). Six comparable screens reviewed, 26 local hashes. Use [Cozy forest](../.agent/tasks/home-field-g1/handoff.md) with restrained quick action. Ignored logs remain local.
- G2 · PASS · [evidence](../.agent/tasks/home-field-g2/evidence.md) · [independent verdict](../.agent/tasks/home-field-g2/verdict.json). 134 hashes, 673 unit and 61 browser tests. [Projection and overlay handoff](../.agent/tasks/home-field-g2/handoff.md).
- G3 · PASS · [evidence](../.agent/tasks/home-field-g3/evidence.md) · [independent verdict](../.agent/tasks/home-field-g3/verdict.json). 152 hashes, 673 unit and 62 browser checks. [HUD integration](../.agent/tasks/home-field-g3/handoff.md). Retest language persistence in G6.
- G4 · PASS · [evidence](../.agent/tasks/home-field-g4/evidence.md) · [independent verdict](../.agent/tasks/home-field-g4/verdict.json). 96 local hashes, 673 unit and 66 browser tests. [First movement](../.agent/tasks/home-field-g4/handoff.md) remembered per player in this browser.
- G5 · PASS · [evidence](../.agent/tasks/home-field-g5/evidence.md) · [independent verdict](../.agent/tasks/home-field-g5/verdict.json). 119 local hashes, 673 unit and 66 browser tests. [Scene handoff](../.agent/tasks/home-field-g5/handoff.md). Foreground leaves briefly overlap boots on desktop.
- G6 · PASS · [evidence](../.agent/tasks/home-field-g6/evidence.md) · [independent verdict](../.agent/tasks/home-field-g6/verdict.json). 158 local hashes, 673 unit and 69 browser tests. [Novice study](../.agent/tasks/home-field-g6/novices.md) pending real participants. [G7 handoff](../.agent/tasks/home-field-g6/handoff.md).
- G5a · PASS · [evidence](../.agent/tasks/home-field-g5a/evidence.md) · [independent verdict](../.agent/tasks/home-field-g5a/verdict.json). Side crowns now lean at most 8°. 86 local hashes, 673 unit and 19 browser checks. [Updated scene](../.agent/tasks/home-field-g5a/handoff.md).
- G7 · PASS · [evidence](../.agent/tasks/home-field-g7/evidence.md) · [independent verdict](../.agent/tasks/home-field-g7/verdict.json). Verified 213 review hashes and all 691 preview files. 673 unit, 125 default E2E plus separate opt-in, 120 returns and 40 resizes. [Device handoff](../.agent/tasks/home-field-g7/handoff.md) pending. Local only.
