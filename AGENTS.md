# Repository Instructions

## Surfaces

This repository contains **two unrelated product surfaces**. Identify which one your task touches before reading the rest of this file or running verify commands — the rest of the file mixes guidance for both.

| Surface | Where the code lives | Verify commands | Design / workflow rules |
| --- | --- | --- | --- |
| **Lore PDF pipeline** — Telegram archiver, OCR, lore generation, dossier rendering | `src/commands/` (entry points), `src/lib/` (implementation), `src/config/`, `data/<channel>/` | `npm test` (unit), `npm run analyze:pdf-structure` (PDF structure check), `npm run regenerate -- --force` (full rerun), `npm run regenerate -- --force --skip-download` (rebuild from local sources) | "Source Review Workflow", "Hashtag Routing Rules", "Tagging Workflow", "PDF Review Workflow", "Renderer Design Rules" sections below |
| **Mushroom Battles** — web game with Telegram Mini App integration (Vue frontend + Express backend + Playwright specs) | `web/` (Vue), `app/server/` (Express), `app/shared/` (shared code), `tests/game/` (specs), `web/public/artifacts/`, `web/public/season-ranks/`, `web/public/achievements/` | `npm test` (all unit), `npm run game:test` (game unit), `npm run game:test:e2e` (Playwright e2e), `npm run game:test:screens` / `:debug` (screenshots) | "UI Verification Rules", "Layout Assertion Rules", "E2E / Integration Test Design Rules", "Inventory Review Rules", `.agent/workflows/ui-design.md` |

Start with the [game documentation map](docs/README.md) and [game vision](docs/game-vision.md).
For the first return home, read the [meadow release plan](docs/meadow-release-plan.md)
and [G2 art direction](docs/meadow-art-direction.md). Check the [R0 transition](docs/meadow-release-plan.md#r0-transition)
before changing requirements or tests. The [journey plan](docs/journey-deferred-plan.md) is deferred.

Shared Telegram protocol helpers come from
`@microwavedev/backpack-game-core/modules/telegram`; Node-only Bot API,
init-data, update-router, and bot-runtime behavior comes from
`@microwavedev/backpack-game-core/server/telegram`. Mushroom retains bot
credentials, webhook and command policy, copy, auth/payment callbacks, route
mounting, lore captions/files, and MTProto channel/OCR/archive workflows. Do
not deep-import the nested core source or move lore command handlers merely
because they use Telegram.

## Script Organization

Treat npm aliases as the public script interface. Before adding, moving, or
invoking game tooling, read [`app/scripts/README.md`](app/scripts/README.md) and
use [`app/scripts/command-manifest.json`](app/scripts/command-manifest.json) for
the machine-readable command and directory classification.

For the lore surface, read [`src/commands/README.md`](src/commands/README.md)
before searching for or invoking a command. Keep `src/commands/run.js` as the
single executable router, group implementations under `src/commands/handlers`,
put reusable code under `src/lib`, and keep environment parsing under
`src/config`. Do not add one launcher file per npm alias or executable files
directly to `src/`; use npm aliases rather than physical command paths in
instructions or handoffs.

- Put validation, provenance, preflight, audit, and release gates in
  `app/scripts/checks/`.
- Put prompt selection, image production, normalization, and review-artifact
  generation in `app/scripts/generation/`.
- Put queue-owned or multi-stage Home Field transitions in
  `app/scripts/workflows/`.
- Put database, wallet, support, season-admin, deployment, and other operator
  tools in `app/scripts/operations/`.
- Put development servers, Playwright suites, and interactive previews in
  `app/scripts/runners/`.
- Keep reusable modules in `app/scripts/lib/`; never expose or invoke them as
  standalone npm commands.
- Reuse Node-only engines from `@microwavedev/backpack-game-core/tooling/*` and
  keep local files as configured wrappers. Do not import core source paths or
  run scripts from inside `vendor/backpack-game-core` directly.
- Use `@microwavedev/backpack-game-core/tooling/geesome-assets` for Geesome
  transport, manifests, read-back verification, and hydration. Mushroom keeps
  its credentials, remote namespace, portrait catalog, paths, and publication
  policy; never commit `GEESOME_API_KEY` or delete tracked portraits before a
  verified manifest and clean-cache build exist.
- Keep the `app/scripts/` root limited to `README.md` and
  `command-manifest.json`. Do not add executable files there.
- Prefer npm aliases in instructions, queue output, tests, and runbooks instead
  of direct implementation paths. The documented deployment shell entry points
  are the intentional exception.
- For routine hosted updates, run `bash/update-production-server.sh`. That
  Mushroom wrapper owns Git and nested-submodule bootstrap, then delegates
  Compose restart, cache cleanup, diagnostics, and health waiting to the pinned
  core shell runner. Do not invoke the nested core runner directly.
- Every new public script must have a `package.json` alias, belong to a command
  family in the manifest, and use one of the five entry-point directories.
- Run `npm run scripts:docs:check` after changing scripts, aliases, the manifest,
  or script documentation.

For game-UI changes specifically:

- Use the wrapper scripts (`npm run game:test:screens`, `npm run game:test:e2e`) rather than `npx playwright test` directly. They pick the right config (`tests/game/playwright.config.js`), start the isolated test backend on a free port, and seed the test SQLite DB.
- To target one regression test inside the e2e suite, run `npx playwright test --config=tests/game/playwright.config.js tests/game/solo-run.spec.js --grep "<test name>"`. Direct `npx playwright test` without `--config` will skip the test-server fixture and fail with a missing `baseURL`.
- The hub manifest's top-level `quickVerifyCommand` / `fullVerifyCommand` are surface-agnostic defaults. The full per-surface mapping lives in `verifyCommandsBySurface` in [submodules.manifest.json](/Users/microwavedev/workspace/microwave-hub/submodules.manifest.json); pick the right entry for the active surface.

Direct-to-main workflow: `mushroom-master` does not use agent feature branches for normal work. Start from `main`, commit completed work on `main`, and push completed `mushroom-master` commits directly to `origin/main` before handoff unless the user explicitly asks not to push or the push is technically blocked. If work is already sitting on an agent feature branch, merge it back into `main` before handoff rather than leaving the fix stranded on that branch. Use a feature branch or PR-only handoff only when the user explicitly asks for one or direct push is technically blocked.

Nested core submodule workflow: reusable backpack mechanics live in
`vendor/backpack-game-core`, a nested Git submodule consumed through the local
`file:vendor/backpack-game-core` package dependency. On fresh checkouts run
`git submodule update --init --recursive` before `npm install` / `npm ci`, and
use `npm run game:core:check` when diagnosing missing-core import failures. If
a task changes core source, commit and push inside `vendor/backpack-game-core`
first, then stage the nested submodule pointer plus any `package-lock.json` /
adapter changes in `mushroom-master`; do not hand off with only a dirty nested
submodule pointer.

Apply a core-first implementation rule before writing Mushroom Battles code.
If behavior can serve both Mushroom and Meat after supplying product
configuration, content, callbacks, or adapters, implement it in
`vendor/backpack-game-core` from the start. Do not first build or copy a shared
implementation in Mushroom with the intention of extracting it later.

The core-first rule covers gameplay/domain logic, backend modules and service
contracts, auth/profile/wallet/gacha/payment abstractions, Telegram runtime,
persistence-neutral repositories, Vue components/pages/composables/services,
shared styles and locale-aware UI structure, asset pipelines, command engines,
and deployment helpers. When core lacks the needed extension point, add that
extension point and its tests in core in the same task. Mushroom-local code at
a shared boundary should be limited to product composition: environment
parsing, module lists, route mounting, database/dialect wiring, product content
and locales, art/catalog data, policy, callbacks, and thin configured wrappers.
Product-specific extensions may stay local, but they must consume public core
facades instead of forking core behavior.

For work that changes both layers, sequence it as: implement and test core;
commit and push core; update the Mushroom pointer and adapters; run Mushroom
parity tests; then commit and push Mushroom. A dirty nested submodule or
duplicated local fallback is not a completed implementation.

Before searching or adding core code, route the concern through
`vendor/backpack-game-core/docs/architecture-routing.md`. Prefer its domain
facades (`modules/loadout`, `modules/gacha`, `modules/wallet`, and so on), keep
consumer imports on package exports, and do not add implementation files to
the core `src/` root.

For scripts backed by core tooling, read
`vendor/backpack-game-core/docs/tooling-routing.md` and invoke the documented
Mushroom npm alias from this repository root. Universal commands receive
`--repo-root .` through the alias; do not execute nested core source or bin
paths directly. Keep product catalogs, thresholds, queues, mutation policy,
and operator workflows in configured Mushroom wrappers.

Cross-game runtime goals: when working on Mushroom Battles backend, storage,
deploy config, shared-core adapters, or code that Meat should reuse, keep the
two-mode target from
[P13.7A - Deployment Modes And Storage Direction](docs/profile-currency-and-core-extraction-plan.md#p137a---deployment-modes-and-storage-direction)
in view. Hosted server mode should use PostgreSQL in Docker as authoritative
community/shared state. Local app mode should use SQLite for local-only
progress and call the hosted server only for community features such as
leaderboards, friends/challenges, optional account linking, or shared seasons.
Prefer Sequelize-backed product repositories that can support both dialects,
and keep `backpack-game-core` persistence-neutral; see also
[docs/game-core-runtime-contracts.md](docs/game-core-runtime-contracts.md).
Do not make local-app progress authoritative for paid purchases, gacha seasons,
support/admin operations, marketplace/trading, or shared rankings unless the
plan is explicitly updated.

Use the repo-local design workflow at [`/.agent/workflows/ui-design.md`](.agent/workflows/ui-design.md) for both renderer (PDF dossier) and autobattler Mini App UI styling. Before changing any app-frontend visual surface (panels, cards, stat tiles, result screens, headers), read Part 2 — especially the Flat Design Rules, the Stat and Metric Card Pattern, and the Dated Design Signals checklist — and self-audit the change against that list before reporting completion. The workflow-governance rules in this file apply repo-wide. For lore work, the repo-specific lore-routing and lore-review rules in this file take precedence over generic workflow guidance. The UI design file is design-only guidance, not workflow governance.

Before debugging an app-frontend symptom that looks like a "weird visual bug" (truncation, mystery clipping, font/figure oddities, layout drift on certain viewports), check [docs/known-issues.md](docs/known-issues.md) first — it lists recurring traps with documented context and acceptable mitigations so you don't re-investigate from scratch or apply a "fix" that's already been tried and rejected. When you discover a new recurring trap or fix one of the listed entries, update that file in the same change.

Use [docs/character-image-prompt-template.md](docs/character-image-prompt-template.md) as the base whenever the task is to produce a character image-generation prompt from repo canon. Read the target character's current canon first, then return one final copy-paste-ready prompt block rather than the raw worksheet.

For full-scene backgrounds and location studies, including manual iterations, follow [environment art direction](docs/environment-art-direction.md) and [opaque scenes](docs/home-field-imagegen-requirements.md#opaque-scenes). Carry forward the owner's reference roles and corrections in the location card. For the arena exterior use [its card](docs/arena-exterior-art.md). Review crops locally with [environment review](docs/environment-review.html).

Use [docs/design-requirements.md](docs/design-requirements.md) as the authoritative canon-facing spec whenever the task touches character design, lore design descriptions, image prompts, portraits, dossier art, or other visual depictions of the Mycelium world and cast. If a visible-character depiction conflicts with that doc, treat it as a canon bug unless the requirement doc is updated in the same change.

For character art read [the hero profile](app/shared/character-styles/) by game ID before writing a prompt. Record owner corrections there. For **local sketches, galleries and battle previews**, follow [preview quality](docs/home-field-chibi-style-reference.md#local-preview-quality). Run `npm run game:home-field:validate -- --preview-thalla` and check the actual copy too. Use full ART-Q2 C frames (128×128) with smooth filtering. Stop on missing or mismatched art. Reserve the 64px draft for explicit pilot comparisons and the pilot itself. Check actual rendered frames at phone size before handoff.

Use transparent_background: true for every new character sheet and retry. Require genuine RGBA transparency in margins and gaps, no matte or chroma backdrop. Check decoded alpha before staging. Reserve keyed processing for existing legacy sources.

For Corven chibi studies and sheets use the game portrait first and `docs/reference/home-field/corven/graphic.png` second. The selected Cyrillic В is the graphic study. B.png is archived and C.png is a walking gesture. Follow the Corven profile and the Corven section of docs/design-requirements.md for costume continuity. Give reviewers the same inputs.

For every character tile batch follow [pattern continuity](docs/home-field-chibi-style-reference.md#pattern-continuity) and design §10-E. Compare the same skin across poses before expanding the batch. Record visible drift as a failed visual check even when geometry passes.

For every chibi study, sheet, retry and recap, give the artist and reviewer the same [motion and state map](docs/character-motion.md) section, [visual reference](docs/character-motion.html), view and required slots. Follow the [comparison steps](docs/character-motion.md#visual-reference) before generation and again at review. Include the relevant pose instructions in the image request. Keep client-only states out of the sheet.

For Thalla walking left, give the artist the [opposite contacts](docs/character-motion.html#contacts) and [handoff](docs/character-motion.md#opposite-contacts). Send the reviewer only unlabelled candidate poses first. Share the key and normal comparison packet after recording the blind reading. Keep the diagram local. Follow the [third-input finding](docs/home-field-chibi-candidate-contract.md#opposite-contact-review) and judge the legs independently of the arm swing.

Use the [manual pose prompt](docs/home-field-chibi-style-reference.md#manual-pose-prompt) for hand-written studies. Include the requirements links and their visual instructions in the actual prompt and verify both before generation. For every field chibi and every pose derived from it, including manual studies, retries and handoffs, follow the [silhouette review](docs/home-field-chibi-style-reference.md#silhouette-review) before assessing motion. A blind first impression is a preliminary observation only. Before the verdict the coordinator must give the author and independent reviewer the same references, actual prompt and checks under design §§10-E and 11. Record separate verdicts for proportions, markings and motion. A failed or missing likeness review blocks expansion even if movement improves.

The following queue and 64px requirements apply to **production field sprite proofs**.

For fresh Thalla recovery use [direction panels](docs/home-field-chibi-candidate-contract.md#direction-panels). Artist and independent reviewer follow this section. The 8×4 grid describes the assembled source only. Run the [blind motion review](docs/home-field-chibi-candidate-contract.md#blind-motion-review) at phone size before sharing the artist verdict or retrying a panel.

Follow docs/home-field-chibi-style-reference.md and style.chibiFit for all six field heroes. Use built-in image_gen locally without asking again. Open both with view_image, log both SHA-256 hashes and attach via referenced_image_paths in order. Game portrait first, then selected B.png with handheld lantern for Thalla or neutral A.png for everyone else. C.png guides expression only. Stop if either input is missing. No paid API or public writes. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B. After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames. Run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` first. Use its SourceGate recovery production attempt when the recorded `localSourceMode.sourcePath` is blocked. Keep the original under `.agent/home-field-workspace/supplied/` and verify its SHA-256 against the saved bytes and exclusions. Pass the same fresh `--source` to preflight, archive and stage in order. Stop on failure. Verify and palette-audit the derived reference proxy and grouped sheet before split, then follow all candidate, evidence, preview, visual and verdict gates. Human approval remains separate.

For Home Field chibi production-run prompts and queue work, do not collapse "the queue blocked correctly" into "the production run succeeded." If a user asks for another production-ready run while `home-field-generation-queue.json` reports a blocked `sourceGate`, treat the production objective as still unmet: do not call the clean block healthy production output, and do not rerun the blocked source hash. The next pasted prompt must stay queue-only: tell the agent to run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` and use the printed queue `SourceGate recovery production attempt` results to generate what is needed. Put method-change details in the queue output, not the pasted prompt; the runner must follow the printed `sourceGateRecovery` section to create or adopt a new complete `8x4` local source or an explicit documented repair method, then validate that new source through preflight, archive, stage, palette audits, split, candidate, evidence, preview, and verdict. Do not adopt any source or candidate hash listed in `sourceGateRecovery.exhaustedRepairSources`; this includes user-rejected style sources such as old mushroom monk, beige mascot pawn, elderly gnome, faceless mushroom-token, skull-mask, hollow pin-dot-eye, blank-mask, detached motion/squiggle-mark, cute-but-generic anime, or tiny uniform mascot/token reads. Being better than older rejected lineages is insufficient. Reject a polished high-res anime turnaround normalized down to `512x256`. Require a portrait match even when mechanical validators pass. Reject large glossy/white anime eyes, missing short white hair, brooch/medallion/clasp-like chest ornament or a tiny mascot/token read. It must also stay character-only: no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked shadows, floor/background pieces, or other non-character components outside the main sprite body. For charm-improvement runs, compare the raw generated source, repaired source or candidate, and game portrait; palette repair must preserve portrait likeness and must not flatten Thalla into a hard toy, flat icon, or generic mascot. Do not flip failed visual checks to pass or upgrade `needs_regen` to `needs_review` from mechanical validators, palette/alpha/readability passes, or self-authored `needs_review` prose; clear those only after an absolute portrait visual comparison. If portrait-guided capture is unavailable and only exhausted repair sources exist, report missing fresh authored-source capability instead of rerunning gates or committing the same `needs_regen` verdict. Final handoff must clearly say whether production-ready PNGs were actually produced; a correct blocker report is not production readiness.

For season rank emblem and run-achievement bitmap generation or review, use [docs/season-image-todolist.md](docs/season-image-todolist.md) and [docs/season-image-style-prompt.md](docs/season-image-style-prompt.md) as the workflow source. Production season/rank/achievement bitmap artwork must be created with the imagegen skill/API from the deterministic prompts printed by `npm run game:season:next`; do not author, template, or regenerate these production PNGs with SVG, HTML/CSS, canvas, Puppeteer screenshots, hardcoded glyph paths, procedural medallion drawings, or other deterministic drawing scripts. Deterministic scripts are allowed only to select entries, print prompts, process imagegen raw exports, validate coverage/freshness, build review sheets, and write approved provenance. The pipeline mirrors the artifact one — same `next` / `validate` / `sheet` / `provenance:generate` / `provenance:check` shape under the `npm run game:season:*` aliases, same workspace layout (`.agent/season-image-workspace/{raw,processed,review}/`, gitignored), same shared toolkit (`app/scripts/lib/bitmap-image-toolkit.js`). Production output lives in `web/public/season-ranks/` (4 rank emblems) and `web/public/achievements/` (30 badges — 9 general + 21 character). Until every entry has approved provenance metadata in `app/shared/season-image-metadata.json`, the runtime treats missing PNG/provenance as incomplete production work; runtime fallbacks, if reintroduced, are placeholders only and never bitmap-generation sources. Once `npm run game:season:provenance:check` reports the full current entry count, drop any SVG/glyph fallbacks per the backlog in [`.agent/tasks/season-image-system/spec.md`](.agent/tasks/season-image-system/spec.md). When the user asks for "all season images", "all rank/achievement images", or to see the full season image set, regenerate the deterministic contact sheet via `npm run game:season:sheet` and show `.agent/season-image-workspace/review/contact-sheet.png`; if that command reports byte-identical output, update the underlying PNGs instead of claiming the sheet changed.

For every artifact study, retry, restoration and review, follow the [bitmap workflow](docs/artifact-bitmap-todolist.md#production-workflow). Give the artist and independent reviewer the same [per-ID brief](docs/artifact-image-reference.md#shared-contract), [style and reference inputs](docs/artifact-image-style-prompt.md) and [UI comparison](docs/artifact-bitmap-todolist.md#visual-acceptance). Read the [hub UI review guide](/Users/microwavedev/workspace/microwave-hub/docs/agent-playbook/ui-design-review.md) before planning and again before handoff. Include the functional review in both handoffs. Have the reviewer describe the unlabeled compact card and verify the working connection at full scale before approving its hash. Current rules govern new work even if a historical prompt or command suggests keyed backgrounds or detail normalization.

For requests to see all artifact images, regenerate and show the [official contact sheet](docs/artifact-bitmap-todolist.md#review-sheet). Report identical output honestly. Keep candidates local until accepted.

For fusion-catalog expansions, do not final-handoff while new fusion-only artifacts are still using proxy art unless the user explicitly accepts a partial gameplay-only handoff. The production gate is `npm run game:artifacts:release-check`; it bundles missing-art checks, provenance, full artifact coverage, contact-sheet validation, thumbnail review, `npm run game:fusions:check`, production build, and e2e. Use `npm run game:fusions:check` after changing recipes or fusion-only artifacts so stale hard-coded recipe counts, missing result PNGs, duplicate recipes, and ineligible ingredients fail before the long e2e pass. Fusion UI tests should import `tests/game/fusion-catalog-helpers.js` for expected recipe/grid counts instead of hard-coding catalog sizes.

## Planning, Delegation, and Validation Rules

### Source of Truth

- The user's original request is the primary specification.
- Treat the user's wording as potentially precise; do not silently simplify, broaden, or reinterpret it.
- If the user specifies sequencing, authorship, ownership, inputs, outputs, or validation steps, treat those as architectural constraints, not optional implementation details.
- For non-trivial or multi-stage work, freeze the source of truth before implementation:
  - original request
  - explicit acceptance criteria
  - explicit constraints
  - non-goals
  - open assumptions
- Keep these categories visibly separate:
  - user requirements
  - agent assumptions
  - implementation choices
- Agent assumptions and implementation choices must never silently override user requirements.

### Planning Rules

- When the user asks for a plan, begin with a short Source of truth section.
- That section must include:
  - the original request
  - a changelog-style list of stated criteria and constraints
  - success conditions
  - any open ambiguity that still affects execution
- Before coding from a plan, review the implementation steps and identify which are independent and safe to execute in parallel.
- Do not parallelize steps that:
  - depend on ordered results
  - touch overlapping files
  - modify shared state
  - rely on the output of an earlier unfinished step
- If reviewing a plan or implementation against a plan, evaluate alignment against the original user request first.
- Explicitly call out:
  - omissions
  - drift
  - unsupported additions
  - assumption creep
  - unresolved ambiguity
- After implementation, update the plan step-by-step with:
  - completed, partial, or blocked
  - what was done
  - which files/modules/repos were touched
- When a plan ships, its per-step "Deferred (now backlog)" bullets become **point-in-time snapshots**, not current state. Post-review hardening that lands *after* the plan ships will silently contradict those bullets, and any agent who greps a step section for `🚫` will be fed stale context and may propose fixes for problems that already shipped. Two defences:
  - **Reading-guide banner at the top.** Add a short "this is a historical ship record; §N is the authoritative current backlog; contracts live in `docs/<reference>.md`" note. One banner is cheaper and more reliable than patching every stale bullet individually.
  - **Contract extraction.** When a plan's production-readiness items ship, pull their contracts into a dedicated reference doc (the pattern used by `docs/infra-hardening.md`) rather than leaving them buried in the plan's step sections. Reference docs describe *what the system does now*; plan docs describe *how we got here*. Do not mix the two.
- Individual "Deferred" bullets that resolved after ship should be marked inline with a ✅ and a one-line status update pointing to the reference doc. Leaving them unmarked is worse than wrong — it's actively misleading.

### Delegated Agent Rules

- Use sub-agents only for clearly bounded work.
- For each delegated agent, define:
  - what it may read
  - what it may write
  - what it must not edit
  - the exact completion condition
- Prefer one responsible agent per stage when the workflow has distinct stages such as:
  - authorship
  - evidence collection
  - review
  - translation
  - validation
  - sign-off
- Do not let one agent opportunistically edit every artifact across stages.
- Keep write scopes disjoint whenever possible.
- If multiple agents are active, make ownership explicit by folder, file set, or artifact type.
- If a stage produces inputs for another stage, validate the first stage before handing it off.
- If an agent returns partial, scaffolded, or instruction-leaking output, the same responsible stage should fix it before handoff.
- **Verify subagent findings against the current file before acting on them.** When a subagent (`Agent` / Explore) reports "file X says Y", "line N contains Z", or "this bullet is stale", a direct `Read` or `Grep` confirms whether the finding still matches reality. Subagent outputs can lag behind recent edits, miscount lines, or hallucinate matches — especially for audits that span many files. The cost of one verification read is far smaller than the cost of a misdirected edit, and several times this session an audit flagged content that had already been fixed minutes earlier. Treat subagent reports as *leads*, not as authoritative snapshots.

### Parallel Work Rules

- Treat multi-agent parallel work as normal, but keep scope narrow and explicit.
- Prefer parallelization only for independent tasks with disjoint write scopes.
- Prefer one aggregated search or one parallel batch over repeated serial probing.
- Before more than two exploratory commands for the same question, stop and collapse the work into:
  - one aggregated search, or
  - one parallel read-only batch
- Do not run broad formatting, repo-wide rewrites, mass refreshes, or metadata churn when another agent may be active in the same area.
- Prefer finishing one folder, one module cluster, or one document cluster at a time instead of mixing unrelated work in a single batch.

### Validation Rules

- Validate after each meaningful stage, not only at the end.
- Do not translate, publish, merge, or sign off from an unvalidated intermediate artifact when a cheap validation step exists.
- Prefer executable validation over advisory wording.
- If validation fails, make the smallest targeted fix and rerun validation.
- Do not rewrite unrelated content when a narrow repair is enough.
- Do not report completion unless:
  - required artifacts exist
  - validation passed
  - the claimed completion state matches the actual files on disk
- **Before implementing or changing any game-play behavior**, read [docs/game-requirements.md](docs/game-requirements.md). It is the authoritative behavioral spec — every rule there is testable, and violating one is a bug. If a change conflicts with a requirement, update the requirement doc in the same commit (with user approval) so the spec and code stay in sync. Do not treat balance.md, plan docs, or inline code comments as the source of truth for game rules — those describe rationale and history, not the current contract.
- **Before implementing or changing any character/lore/image-facing design behavior**, read [docs/design-requirements.md](docs/design-requirements.md). It is the authoritative visual-and-lore design spec for canon-facing depictions of the world and heroines. If a change conflicts with a requirement, update the requirement doc in the same commit (with user approval) so the spec and output stay in sync.
- **Visible ears rule:** when a mushroom heroine's ears are visible in an image, portrait, prompt target, dossier render, or other depiction, they must be **elf ears**.

### Requirement Traceability Rules

- Every requirement in [docs/game-requirements.md](docs/game-requirements.md) is labeled with a section-letter ID (e.g. `1-A`, `4-G`, `8-B`). Use these IDs to trace requirements through tests and UI screens.
- **Test descriptions must reference the requirement IDs they verify** using the `[Req X-Y]` prefix format. Example: `test('[Req 4-G] shop refresh costs 1 coin for first 3 refreshes', ...)`.
- When adding a new test for game behavior, identify which requirement(s) the test checks and include the `[Req ...]` prefix. If no requirement exists for the behavior, either it is infrastructure (no tag needed) or the requirement doc needs updating first.
- When adding or changing a game requirement, check that at least one test covers it by grepping for the requirement ID. Uncovered requirements are gaps — flag them.
- **Screenshot and E2E tests must verify that all UI elements implied by requirements are present on screen.** For any requirement that describes user-visible state (coins, lives, shop items, grid cells, round number, replay controls, ready button), the screenshot or E2E test covering that screen must assert the element exists, is visible, and shows the expected value.
- When reviewing screenshot test coverage, cross-reference the requirement IDs: every requirement that implies a visible UI element should have a corresponding assertion in at least one Playwright spec. Missing coverage is a gap to flag, not silently skip.

### UI Verification Rules

- For any user-visible UI change, functional tests alone are insufficient.
- Every changed UI surface must have:
  - at least one fresh screenshot generated from the current code
  - at least one executable visual or layout assertion
  - proof that key controls remain visible, reachable, and not overlapped
  - proof that intended grid, board, inventory, or container dimensions match the spec
- Saved screenshots without assertions are evidence artifacts, not verification.
- If a layout, composition, or dimension changed, all prior screenshot proof for that screen is stale until regenerated.
- If the user reports that a screen looks broken, inspect the current rendered screen or a freshly generated screenshot before claiming coverage.
- If the user asks to review E2E screenshots, open the corresponding `.json` sidecar files from `captureScreenshot` first. Treat any non-empty `brokenImages` array, `overflowX: true`, unexpected non-zero `document.scrollY` on a newly entered screen, or raw backend-like status token visible in a localized UI as an actionable visual regression even when the Playwright command passed; then inspect the PNG for layout, cropping, overlap, and missing expected elements.
- Keep functional proof and visual proof separate in evidence. A passing interaction flow does not imply correct layout.
- **Cross-check screenshots against game requirements and user flows.** When a screen is captured, verify that every requirement-driven element is present: e.g. the prep screen must show shop items (`4-D`), coin HUD (`4-A`), inventory grid cells (`2-A`), and the ready/start button; the replay screen must show battle status and replay log (`13-A`); the round result must show outcome, rewards (`9-A`), and rating changes (`10-A`). If an element implied by a requirement is missing from the screenshot, that is a bug to flag.
- **Desktop prep columns must be visually coherent, not merely present.** When reviewing or asserting the desktop prep screenshot, treat it as broken if the shop column floats above/below the backpack+inventory column, if a large empty left or right column gap appears, if the HUD wedges between the columns, or if the column top edges are not aligned within a small visual tolerance. The intended desktop read is: round heading, HUD, then one cohesive two-column workspace with backpack+inventory on the left and shop+sell zone on the right, followed by actions.
- **Before writing or reviewing E2E tests**, read [docs/user-flows.md](docs/user-flows.md). It is the authoritative screen-flow spec — every step lists the screen, visible elements, user actions, and expected assertions. E2E tests must follow these flows and assert the elements listed at each step. If a flow is missing or wrong, update it in the same commit.

### Layout Assertion Rules

- When a UI includes grids, boards, inventories, previews, overlays, or floating controls, verify geometry with executable checks.
- Prefer assertions for:
  - cell counts
  - bounding boxes
  - non-overlap between controls and visual surfaces
  - intended horizontal vs vertical orientation
  - consistent cell size across related surfaces
- For battle-prep, builder, and similar composition-heavy screens, include at least one assertion that the primary call-to-action is outside the visual surface and remains clickable.

### E2E / Integration Test Design Rules

- Write e2e tests as **integration flows that mirror real user journeys**, not as isolated unit-like assertions.
- A single test should cover a full flow: e.g. buy artifact → undo purchase → place in inventory → refresh page to verify persistence → save loadout → start battle → watch replay.
- Only split into a separate test when an interaction **conflicts** with the happy path (e.g. budget exhaustion is a separate test from the main flow because it requires different preconditions).
- **Seed deterministic state via server APIs** (e.g. `POST /api/game-run/start`, `POST /api/game-run/:id/buy`), not via `localStorage` injection. Tests should prove server-side persistence works, not just client-side state. The legacy `PUT /api/shop-state` and `PUT /api/artifact-loadout` endpoints were deleted 2026-04-13 and are no longer available.
- **Always verify state survives a page refresh** when testing features that persist data. Navigate away and back, then re-assert.
- For shop/container/inventory interactions, use **click-based actions** as the primary test path (matching the primary UI interaction). Playwright's `page.dragTo()` is unreliable for HTML5 drag handlers in headless Chromium — see [docs/flaky-tests.md](docs/flaky-tests.md) — so prefer click-based UX or hit the underlying API directly when the behavior under test is server-side state.
- Prefer `@click.stop` assertions (e.g. sell button) over drag-to-shop for undo/refund flows.
- Name tests by the user journey they cover, not by the technical mechanism: "full shop flow: buy, undo, place, persist on refresh, save, battle" — not "drag-and-drop API fires correctly".
- **Dual-viewport screenshots are required for screens whose layout is touched in the current PR.** Mobile: `page.setViewportSize({ width: 375, height: 667 })`. Desktop: `page.setViewportSize({ width: 1280, height: 800 })`. Use the `saveShotDual()` helper in `tests/game/solo-run.spec.js` / `screenshots.spec.js`. Cross-check against the "Above the fold (mobile)" and "Desktop note" blocks in [docs/user-flows.md](docs/user-flows.md) — if a critical action or info element listed there is not visible in the screenshot, it's a layout bug to flag. Pre-existing single-viewport baselines for screens not touched in the current PR may stay until the next time that screen is edited. New baselines must always be dual.
- Use captureScreenshot with distinct mobile and desktop filenames in the isolated run. These screenshots are evidence artifacts that reviewers and agents can inspect without running the suite.

### Backend Scenario vs Unit Test Rules

These rules govern `tests/game/*.test.js` (Node.js `node:test` runner) — the backend/service-level test suite, distinct from the Playwright e2e rules above.

- Keep both **unit tests** (one invariant per test, direct function calls, fake I/O) and **scenario tests** (one long flow, multi-phase, real DB). They complement each other; do not replace one with the other.
- **Unit tests** are for invariants that are expressible as a single input/output contract: pure functions, validators, middleware, registries, helpers, token buckets, deterministic generators. Write them against fake `req`/`res` objects or direct function calls — do not spin up real I/O for these.
- **Scenario tests** are for emergent bugs that only appear when multiple invariants interact: copy-forward after a sell, concurrency on top of a fresh shop offer, refund ledger consistency across round boundaries, cross-phase state drift. Write them as one long `test()` block with explicit phase comments and checkpoint assertions between phases.
- A new scenario test is warranted when the interaction it covers is not reachable from any single unit test. If the bug you want to catch is expressible as "X invariant holds," write a unit test. If it is expressible as "X invariant holds *after Y happens on top of Z state*," write a scenario phase.
- Scenario tests should have **checkpoint assertions between phases**, not a single assertion at the end. When a scenario test fails, the failure message must point at the specific phase — otherwise debugging cost outweighs the value.
- **Do not delete unit tests** when adding a scenario test that covers the same invariant. The scenario test catches emergent issues; the unit test pinpoints root cause. Losing either makes the other less useful.
- When a scenario test fails, the first response is to read the failing phase, not to rerun the whole suite. If the phase assertion is flaky, fix the flake at the phase — do not add broad retries around the entire scenario.
- Keep **one scenario test per user journey**, not one per invariant. Typical journeys in this repo: full solo run, challenge-mode isolation, legacy single-battle flow, reload/resume. Granular invariants stay as unit tests.
- Scenario tests use real DB via `freshDb()` and real service calls. Middleware, pure functions, and helpers should never reach the DB — keep those at the unit level.
- Name scenario tests by the journey, not the mechanism: `'solo run scenario: start → buy → reload → resolve → sell → ghost → history'` — not `'run-lifecycle integration test'`.
- When adding or moving assertions, ask which side of the split they belong on. If the answer is "both," prefer a unit test for the invariant *and* a scenario phase that exercises the invariant under realistic preconditions.
- A scenario test should complete in under ~5 seconds. If it grows slower than that, split along journey boundaries (e.g. one scenario for rounds 1-3, one for rounds 4-9), not along invariant boundaries.
- **Keep at least one scenario per journey running on production defaults.** Helper overrides like `seedRunLoadout` that delete auto-seeded state and replace it with a deterministic minimal loadout are useful for controlling budget and pinning invariants, but they **bypass the seeding → consumer pipeline entirely**. If every scenario uses the override, a bug in the pipeline between "run starts" and "first consumer reads loadout" (e.g. auto-seeded starter preset interacting with the coin-budget validator in `getActiveSnapshot`) is invisible to the suite. Production defaults must be exercised end-to-end by something. The cost is one extra scenario; the payoff is that seeding regressions no longer ship unnoticed.
- When a new piece of state is **auto-seeded on run start** (starter preset, opening shop offer, initial bag, opening mod, any implicit write), the same PR that introduces it must add or update at least one scenario test that (a) does not override the seeding and (b) drives the run far enough to reach every downstream consumer of the seeded state — buy flow, validator, resolve, snapshot, ghost path. "Assert the row exists" after `startGameRun` is not enough; the bug will live in whichever consumer the assertion doesn't touch.
- When you write a regression test for a specific error message, drive the setup all the way to the **actual failure state**, not a simpler variant. A test that buys 1 item reproduces a different cost total than a test that buys 5 items — and a narrower fix can pass the first while the second still trips. Read the error message carefully, compute the specific numeric state that produced it, and reproduce that exact state in the test setup.
- **Prefer backend env-var overrides over direct SQL when a test needs elevated game state.** If the backend exposes a scalar multiplier or override that produces the required state through normal code paths (e.g. `REWARD_MULTIPLIER` to earn mycelium), use it instead of `UPDATE player_mushrooms SET mycelium = N`. Direct SQL bypasses the earning pipeline entirely — bugs in that pipeline are then invisible to the test. The env-var path tests real behavior and keeps setup readable. Reserve raw SQL writes for state that has no env-var equivalent (e.g. setting `active_portrait` when the service call `switchPortrait` is itself what's under test). See `tests/game/helpers.js:earnMycelium` as the canonical example.

### UI Test Efficiency Rules

- Prefer the repo helper command over ad hoc port debugging for screenshot verification:
  - `npm run game:test:screens`
  - `npm run game:test:screens:debug`
- Those commands are the preferred path because they choose isolated Playwright ports automatically and avoid repeated manual `pgrep`, `lsof`, and `curl` probing.
- If a visual test appears stuck, rerun with `npm run game:test:screens:debug` before doing manual process inspection.
- Keep explicit stage logs inside screenshot-heavy Playwright specs so the current screen or wait point is visible in command output.
- When a screenshot suite stalls, first identify the last printed stage log and fix the specific wait or interaction around that screen instead of adding broad timeouts.

### Character Portrait And Bubble Rules

- When a screen overlays speech bubbles, labels, or callouts onto character portraits, prefer per-character configuration over one global visual offset.
- Keep portrait framing and bubble anchoring in the same config object when they are visually coupled.
- For the autobattler frontend, keep that config in [web/src/replay-portrait-config.js](web/src/replay-portrait-config.js) and treat that file as the source of truth for portrait framing and replay-bubble placement.
- Treat these config fields as part of the UI contract:
  - portrait object-position or equivalent image crop controls
  - bubble top/side offsets
  - bubble tail anchor
  - configured head/face anchor coordinates used by tests to prove the bubble does not cover the speaking character's face
- For `object-position: '<x>% <y>%'` portrait tuning in this repo:
  - increasing the second percent moves the visible framing upward
  - decreasing the second percent moves the visible framing downward
  - do not rely on intuition here; verify each change against a freshly regenerated screenshot
- Box-only geometry checks are insufficient for this surface. A bubble can be inside the portrait, above the name, and still cover or crowd the character's face. When adding or adjusting a portrait variant, define or verify its head/face band in [web/src/replay-portrait-config.js](web/src/replay-portrait-config.js), then assert the bubble body is inside the portrait image, outside that face band, clear of the tail tip, and above the name overlay. Preferred placement is near the head with visible breathing room between the head and bubble tail; use an above-head bubble with a downward tail when the portrait has enough empty space above the character.
- When portrait or bubble positioning is wrong for a specific character, adjust [web/src/replay-portrait-config.js](web/src/replay-portrait-config.js) first before changing shared CSS or component structure.
- For cast-wide portrait or bubble changes, generate a fresh all-characters review screenshot from the current code and inspect it before sign-off. Also generate deterministic per-character review crops (one image per character group) so variants can be checked one by one without scanning a single tall screenshot.
- If one or more characters are still framed incorrectly after the first pass, adjust the config and regenerate the review screenshot instead of patching unrelated global CSS.
- For this kind of surface, tests should prove:
  - all expected character cards render
  - all expected bubbles render
  - every configured portrait variant renders in the bubble-review surface
  - bubble/body geometry is checked against the configured head/face anchor, not only against the card rectangle
  - the cast-wide review screenshot was regenerated from the current config
  - per-character review screenshots and their JSON sidecars were regenerated in the same pass

### Inventory Review Rules

- When changing inventory rendering, artifact placement rules, bot loadout generation, or any fighter card that embeds an inventory, verify against a cast-wide random inventory review surface in addition to the main screen that triggered the change.
- For the autobattler frontend, use the dev review screen at `?screen=inventory-review` as the visual audit surface for generated inventories.
- That review surface must be powered by the real backend bot-loadout generator, not handcrafted frontend-only sample data.
- Inventory review tests should prove:
  - the expected number of seeded random review cards rendered
  - each card contains the full `3×2` inventory cell count
  - every rendered artifact piece stays fully inside its inventory bounds
  - a fresh screenshot of the review surface was regenerated in the same pass
- If an inventory looks wrong in a replay, results card, or home summary, first verify whether the data itself is invalid on the inventory-review screen before tuning card layout CSS.

### Local asset versions

Check [local art retention](docs/asset-retention.md) and `npm run assets:status -- --id <id>`
before replacing art. For new disposable fitted artifact PNGs use `assets:draft`.
Keep the source export and approvals outside the disposable attempt. Pin shared
inputs with `.keep`. Use `assets:retire` only after explicit sign-off. After
14 days inspect `assets:cleanup -- --dry-run` before applying its preview.
Leave historical workspaces, seasonal art and Home Field inputs in place.
Use the proof workflow below for QA captures.

### Repo-Local Proof Loop

Follow [Mushroom evidence retention](docs/evidence-retention-plan.md#operating-procedure).
Set EVIDENCE_TASK, EVIDENCE_AC and EVIDENCE_COMMAND for reviewed runs.
Use a new run for each attempt, pin irreplaceable baselines and unresolved issues,
and commit compact manifests with independent decisions. Never overwrite
sealed raw or treat history or an expiry receipt as current verification.
Use the configured reporters. Do not pass a reporter override. Inspect the
printed cache run. Ordinary passing tests publish validated latest scenes.
Use `npm run -s evidence:compare -- latest --review` without replaying the game.
Use QA_SCENES with exact keys or PNG names to limit a capture. Keep baseline
approval with the owner. Never approve a live scene, change a seal or infer
retirement from a partial suite. For [routine comparisons](docs/compare-scenes.md) use
`npm run -s evidence:compare -- RUN_A RUN_B SCENE.png` with optional
`--review`. Leave these runs unpinned and export only on request. Default successful
Playwright regressions and scratch runs expire after 24 hours. Keep the final
acceptance in a focused run and close it after independent PASS for permanent
retention. Use `evidence:replace` for superseded named drafts. Keep intermediate
screenshots in managed runs, never in task or art workspaces.
Only after confirming a failure or abandoned attempt is no longer needed, use
`npm run evidence:resolve -- RUN`. Never resolve live or unresolved work.
Investigate warnings about skipped records or cache size. Never sweep old
workspaces, test-results or tmp builds by name. Keep disposable databases,
compiler caches and checkout mirrors out of task and art workspaces. Use a
private scratch directory and remove it after checking the handoff. Reference
the retained originals instead of copying whole raw trees into session folders.

For non-trivial, multi-stage, or resume-likely work, keep durable proof inside the repository under:

- `.agent/tasks/<task-id>/`

Recommended task artifact set:

- `spec.md`
- `evidence.md`
- `evidence.json`
- `verdict.json`
- `problems.md` when verification is not fully passing
- `manifest.json` binding the run, revision, AC, command and temporary file hashes

Use this workflow when:

- the task spans multiple stages or sessions
- the task has meaningful acceptance criteria
- the task includes renderer, lore, generation, screenshot, or validation-heavy work
- another agent may need to resume or audit the work later

It may be skipped for:

- tiny one-file fixes
- trivial wording changes
- short tasks where the proof is obvious from the changed file and one direct validation step

Task-id guidance:

- use short, stable, descriptive IDs
- prefer hyphenated IDs such as `renderer-page-break-fix` or `wiki-auth-flow`
- reuse the existing task folder when continuing the same task instead of creating near-duplicates

### Spec Artifact Rules

For tasks using `.agent/tasks/<task-id>/spec.md`:

- freeze the task before implementation
- preserve the original task statement
- include explicit acceptance criteria labeled `AC1`, `AC2`, `AC3`, and so on
- include constraints
- include non-goals
- include open assumptions only when they remain unresolved
- include a concise verification plan when practical

Acceptance criteria rules:

- each criterion should be independently verifiable
- criteria IDs must remain stable across later updates to the same task
- implementation reports and verification reports should map back to the criterion IDs rather than using vague summary claims

### Evidence Rules

For tasks using the proof loop, the implementation stage should leave a durable evidence bundle after coding and before final sign-off.

Evidence expectations:

- `evidence.md` should summarize what was implemented and how each acceptance criterion was checked
- `evidence.json` should record criterion-level status using:
  - `PASS`
  - `FAIL`
  - `UNKNOWN`
- every claimed `PASS` must cite concrete proof from the current repository state
- `FAIL` and `UNKNOWN` must explain the missing proof or contradiction
- temporary proof belongs in `.agent/cache/runs/<id>/raw/` with the reviewed manifest in Git
- every claimed visual `PASS` must cite the current screenshot file path and the command that regenerated it

Recommended raw artifacts:

- targeted test command output
- regeneration logs
- lint output
- screenshot captures
- timestamp checks for regenerated outputs
- command transcripts needed for a fresh verifier to reproduce the result

For renderer, lore, and generation-heavy work:

- prefer saved HTML, PDF, page-image, screenshot, and timestamp proof over narrative-only claims
- if freshness matters, capture the regeneration start time and the resulting file modification times in the raw artifacts

### Fresh Verification Rules

For tasks using the proof loop, perform a fresh verification pass after implementation.

Fresh verifier rules:

- the verifier pass must evaluate the current repository state, not the builder's narrative
- rerun the relevant checks wherever practical
- do not edit production code during the verifier pass
- do not patch evidence files just to make the task appear complete
- only mark a criterion `PASS` if it is proven now from the current files and command results

Role separation guidance:

- the same agent may build and collect evidence when needed
- the final verification pass should be done from a fresh review perspective
- if verification fails, switch back into narrow repair mode before re-verifying

### Problems Artifact Rules

When fresh verification is not fully passing, write `.agent/tasks/<task-id>/problems.md`.

For each non-`PASS` criterion, include:

- criterion ID and criterion text
- status
- why it is not proven
- minimal reproduction steps
- expected vs actual behavior
- affected files
- the smallest safe fix
- a short corrective hint

Problems-file rules:

- prefer one clearly scoped problem entry per failing criterion
- describe the smallest repair that would unblock verification
- do not mix unrelated fixes into the same problem entry
- after a fix, regenerate the evidence bundle before running fresh verification again

### Review and Reporting Rules

- Before summarizing implementation, inspect the current contents of the affected files or docs.
- Do not infer final behavior from issue titles, filenames, commit messages, or diff size alone.
- For reviews, plans, and decision docs, lead with:
  - capabilities
  - workflows
  - modules
  - routes
  - commands
  - tests
  - architecture decisions
- Do not lead with "top changed files" unless the files themselves are the real implementation surface.
- Before handoff, do a final alignment pass against the original request and explicitly call out:
  - remaining drift
  - unsupported additions
  - open assumptions
  - partial completion

### Authored vs Generated Content

- Distinguish clearly between generated evidence and authored outputs.
- Generated evidence may be refreshed.
- Authored outputs must be preserved unless the user asked to rewrite them.
- If an authored file still contains stale generated scaffolding, replace the scaffolding rather than editing around it.
- Final authored artifacts must read like finished human-grade deliverables, not like templates or agent scratchpads.
- Do not leave TODO markers, instruction text, or template guidance in final output.

### Design and Workflow Precision

- If the request describes how a design or workflow should be produced, preserve that process in the implementation.
- When a request contains words like first, after, from, using, based on, through, or instead of, treat them as possible sequencing constraints.
- For workflow-heavy work, make key states and transitions explicit.
- For UI or workflow changes, define the important screens, states, and user-visible transitions before calling the work complete.
- When practical, capture proof of those states with tests, screenshots, or structured verification artifacts.

### General Agent Effectiveness Rules

- Prefer current workspace inspection over historical reconstruction.
- Prefer helper scripts and existing project commands over rebuilding workflows manually.
- Prefer one good search over many narrow probes.
- Keep edits local, intentional, and easy to review.
- Avoid hidden assumptions; state them briefly when they matter.
- Separate evidence gathering, implementation, validation, and reporting mentally even if one agent performs multiple stages.
- After planned implementation, always perform a self-review before reporting completion.

## Source Review Workflow

When reviewing or improving lore in this repository:

- Do the review as an agent task, not as an OpenAI API prompt.
- Read `data/<channel>/messages/*.md` first only when source understanding is still missing for the current review cycle.
- If the source markdown files were already analyzed earlier in the same review cycle, do not re-read all of them again before reviewing the generated lore and page images.
- In that case, reuse the prior source understanding and review the current result against:
  - `data/<channel>/generated/mushroom-lore.md`
  - `data/<channel>/characters/*/manifest.json`
  - `data/<channel>/generated/page-images/`
- After reviewing the generated result, explicitly decide whether the issue is best fixed by:
  - source hashtag routing
  - deterministic markdown normalization / contextual routing
  - deterministic post-generation preservation of required names/details
  - renderer/layout logic
  - lore generation prompt changes
- Prefer adjusting deterministic rules when the output drops or misplaces source-grounded named entities, weaknesses, artifacts, locations, or short title-card facts that are already present in the archived markdown.

## Hashtag Routing Rules

Agent-assigned hashtags are the authoritative routing source for lore inclusion and character grouping.

Use these hashtags in source Telegram messages and archived markdown:

- `#general_lore`
  - include this message in compact general world context
- `#character_<key>`
  - include this message in the dossier for that character
  - example: `#character_thalla`
- `#exclude_lore`
  - exclude this message from lore generation entirely

Rules:

- If explicit hashtags are present, prefer them over heuristic mention matching.
- If a source message is still untagged, treat it as pending separation and keep it available as broad fallback context until it is tagged.
- Hashtags belong in the source Telegram message text/caption and must also appear under `## Hashtags` in the archived markdown.
- Lore text itself should not keep the hashtags; they are routing metadata, not narrative content.

## Tagging Workflow

After analysis, apply routing by calling the local tagging script instead of only describing the desired tags in prose.

Use:

- `npm run set-message-hashtags -- --id <messageId> --hashtags "#general_lore #character_thalla"`

Expected behavior:

- updates the live Telegram source message
- refreshes the corresponding archived markdown file
- stores the tags under `## Hashtags`

For OCR records, use `npm run set-ocr-hashtags -- --ids 5,6,7 --hashtags "#general_lore"`.

When tagging:

- prefer concise stable character keys such as `thalla`, `lomie`, `kirt`
- use `#general_lore` only when the message materially contributes to world context
- use `#exclude_lore` for noise, maintenance content, generated artifacts, or source content that should not feed lore generation

## PDF Review Workflow

When reviewing the generated lore result visually:

- Treat `data/<channel>/generated/page-images/` as the primary visual review input.
- Read `data/<channel>/generated/page-images/manifest.json` to get page order.
- Use `data/<channel>/generated/mushroom-lore.md` only as a supporting normalized output when a visual issue needs root-cause analysis.
- Treat `data/<channel>/characters/*/manifest.json` as the canonical source for which image belongs to which character.
- For render-only or authored-lore workflows, treat `data/<channel>/generated/mushroom-lore.md` as canonical authored input rather than something to be heuristically re-parsed into sections.
- Prefer freshly regenerated `page-images/` and timestamped HTML/PDF outputs over a previously opened local PDF viewer, which may still show an older cached file.

## Review Priorities

When inspecting the generated lore and page images, prioritize:

1. Whether source-tagged content appears in the correct general-lore or character section.
2. Whether each character intro keeps the correct image with the correct overview text relative to the source markdown and character manifests.
3. Section hierarchy and page flow.
4. Whitespace balance and oversized empty regions.
5. Awkward page breaks, orphaned headings, detached subsections, and image sizing/background issues.

## Fix Strategy

When proposing or applying fixes:

1. Check hashtag routing, source Markdown normalization and OCR cleanup before changing lore prompts.
2. Prefer deterministic post-generation preservation rules before prompt changes when the generated markdown drops required names or compresses away short source-grounded entities.
3. Prefer deterministic renderer/layout fixes before prompt changes for visual issues.
4. Prefer source markdown and OCR text over manifest/image-description fields when resolving character content.
5. Do not add a new OpenAI API review step for page-image inspection; keep that as an agent review workflow.
6. When a deterministic preservation rule is added or adjusted, review the regenerated result for overreach:
   - accidental insertion of low-value quoted fragments
   - duplicated names
   - names restored into the wrong subsection
   - stylistic bloat that should instead be handled by narrower matching rules
7. If a deterministic rule restores too much, narrow the matching logic or add explicit allow/deny behavior before weakening the prompt.
8. If you change canonical character image manifests or other generated-only lore inputs without changing source Telegram content, regenerate with `npm run regenerate -- --force` so HTML/PDF/page-images bypass the source-hash cache.
9. After any forced regeneration, verify freshness before reviewing visuals: confirm `generated/mushroom-lore.html`, `generated/mushroom-lore.pdf`, and the relevant files under `generated/page-images/` have modification times newer than the regeneration start time, then inspect those freshly written files rather than relying on a previously opened viewer snapshot.
10. If you only need to re-check renderer/layout/style/prompt effects against already archived local inputs, use `npm run regenerate -- --force --skip-download` to skip the Telegram download phase while rebuilding from stored markdown/manifests. That mode should still upload the resulting PDF through the bot/channel delivery path.
11. When debugging a visual artifact, first classify it as one of:
   - content flow or markdown structure
   - ornament asset placement
   - background pattern or page texture
   - viewer freshness/cache mismatch
12. If the issue is ornament overlap, prefer adjusting CSS positioning, size, opacity, or print-only visibility before replacing or deleting the ornament asset itself.
13. After a renderer-side visual fix that should be reviewed outside the workspace, send the freshly generated timestamped PDF through the Telegram delivery path so the reviewer is not comparing against an older cached export.

## Renderer Design Rules

When changing the HTML/PDF renderer or reviewing visual output, treat this repository as having one primary UI surface: a printable lore dossier that is also inspected through `generated/page-images/`.

Adapt design decisions to this repo, not to app-style dashboards from other projects:

- prefer document layout, reading flow, and print stability over interactive-app patterns
- do not introduce admin-panel, cabinet-tab, settings-strip, or segmented-control UI metaphors unless the repo later adds an actual app surface that needs them
- optimize first for A4 PDF output and page-image review, then verify the browser/mobile fallback remains readable

### Core Principle: Readable Print Density

- Keep content dense enough for a dossier, but never cramped.
- Preserve generous whitespace around section starts, character intros, and images so page flow stays legible in screenshots.
- Avoid decorative wrappers that consume space without improving structure.
- Use visual emphasis to clarify hierarchy, not to simulate an app UI.

### Layout Hierarchy

Prefer this document hierarchy:

1. Title and short opening context.
2. Major section headings such as general lore and characters.
3. Character dossier blocks with intro image plus overview text.
4. Supporting subsections and body prose.

Rules:

- keep the hierarchy shallow and obvious in both markdown and rendered HTML
- do not nest multiple framed containers inside each other
- reserve the strongest visual treatment for the page body, major headings, and character intro blocks
- use separators, spacing, and heading scale to show structure before adding new boxes, fills, or ornaments

### Character Intro and Image Rules

- Treat the character intro block as the key layout unit for character sections.
- Keep the canonical manifest image attached to the correct character overview text.
- Prefer stable side-by-side portrait handling and stacked fallback for wider images or narrow viewports.
- Avoid image treatments that overpower the text or create large dead zones on the page.
- If image sizing or placement breaks page flow, prefer renderer/layout fixes before prompt changes.

### Spacing and Density

- Prefer consistent vertical rhythm over local one-off tweaks.
- Heading spacing should make section boundaries obvious without wasting half a page.
- Images, `hr` separators, and intro blocks should have enough margin to prevent collisions with nearby headings and paragraphs.
- Avoid oversized empty regions, especially after headings, around images, and near page bottoms.

### Color, Typography, and Ornamentation

- Preserve the established warm parchment/mushroom visual language in [`src/lib/render.js`](src/lib/render.js).
- For future mushroom UI work in this repository, prefer a light pastel palette direction: soft creams, moss-tinted off-whites, muted sage, pale amber, dusty peach, and other gentle natural tones.
- Avoid dark-theme defaults for new UI direction unless a specific screen or review task explicitly requires them.
- Reuse the existing renderer CSS variables when adjusting palette values instead of scattering unrelated hardcoded colors.
- Typography should feel like a dossier or field guide: readable, calm, and print-friendly.
- Decorative ornaments and patterns should remain secondary. If an ornament competes with text, reduce or remove it.
- Distinguish between repeating background textures and discrete page ornaments before making a fix; do not remove a decorative mushroom ornament when the real problem comes from the page background pattern.
- For PDF cleanup, prefer disabling or simplifying a background texture before weakening the main page ornaments if the ornaments are part of the intended visual language.
- Use stronger accent treatment on headings and key dividers, not across large body-text regions.

### Print and Page-Break Rules

- Treat print CSS as first-class behavior, not a final polish pass.
- Avoid orphaned headings, detached subsection labels, and image/text splits that break a character intro across pages awkwardly.
- Prefer `break-inside`, `break-before`, `break-after`, widow, and orphan controls over brittle content hacks.
- When a page-flow problem is visible in screenshots, confirm it in the generated HTML/PDF pair and fix the renderer deterministically where possible.

### Responsive and Review Expectations

- Even though PDF output is primary, keep the HTML readable at narrow widths so local browser inspection remains useful.
- Preserve the existing mobile fallback behavior for character intro blocks unless there is a clear improvement.
- After renderer changes, review the regenerated `page-images/` output for:
  - section hierarchy and page flow
  - whitespace balance
  - image sizing and placement
  - heading attachment to the correct content
  - visual regressions caused by print-only CSS

### What Not To Import From Other Repos

- Do not copy app-specific SCSS conventions, design tokens, or component assumptions from another repository without checking that this repo actually uses them.
- Do not reference missing files such as another repo's shared variablesheets or layout systems in new instructions.
- If reusing outside guidance, translate it into repo-native terms: markdown structure, renderer CSS, Puppeteer print behavior, generated HTML/PDF artifacts, and page-image review.

## Review Outputs

If asked to review the generated result, produce:

- findings ordered by severity
- likely root cause for each issue
- whether the issue contradicts the source markdown/tags or only the generated/normalized output
- whether the fix belongs in hashtag routing, deterministic markdown normalization, renderer CSS, or lore generation
- whether the fix should instead go into deterministic post-generation preservation / must-keep entity handling
- concise next-step recommendations
