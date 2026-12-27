# Home Field Imagegen Requirements

Date: 2026-06-24

This is the current requirements document for Home Field image generation. It defines how generated images must be requested, saved, processed, reviewed, and handed off before they can be treated as usable game assets.

This document is the shared imagegen contract. Family-specific contracts can add stricter rules, but they must not weaken these requirements.

## Related Contracts

- `docs/design-requirements.md` is the canon-facing visual source for the world and characters.
- `docs/home-field-runtime-asset-contract-plan.md` defines runtime-readiness requirements for generated Home Field assets.
- `docs/home-field-agent-flow.md` defines the multi-agent generation, validation, review, and handoff workflow.
- `docs/home-field-scale-contract.md` defines scale and screen-composition constraints.
- `docs/home-field-tileset-contract.md` defines terrain/tile-family constraints.
- `docs/home-field-chibi-candidate-contract.md` defines active-roster chibi-specific constraints.
- `docs/home-field-chibi-style-reference.md` defines the current chibi visual target.
- `docs/home-field-chibi-palette-cleanup-research.md` records palette-audit and cleanup-tool findings for Thalla chibi proof runs.
- `docs/home-field-chibi-regression-ledger.md` records the regressions these requirements are meant to prevent.
- `app/shared/home-field/home-field-generation-queue.json` plus `npm run game:home-field:generation-queue` define the fresh-agent queue output for queue-backed runs. The default output must describe the active run path only; inactive built-in/API fallback history is printed only with `--show-fallbacks`.

## Core Requirements

### IG-1. Freeze The Run Scope Before Imagegen

Every imagegen run must start with a stated scope:

- asset family;
- exact asset IDs;
- candidate vs approved/app-facing output mode;
- required source docs;
- required validation/evidence commands;
- explicit non-goals.

Do not broaden a scoped run because a prompt, helper, or generated output suggests more assets. For the current chibi proof, the scope is `thalla` only.

Queue-backed runs must keep the pasted launcher short and put operational detail in the queue response. The queue command must print, by default, the run title, canonical run doc, prompt-issuance gate, local-source agent instructions, style references, output paths, first-class `--source` commands, validation/evidence commands, stop gates, and final-response fields. For the current Thalla proof, portrait-guided generation is authorized before local staging. The rejected historical path is recorded in `generationContract.stateSheet.localSourceMode.sourcePath`: `.agent/home-field-workspace/supplied/thalla_tetro_cleaned_2026-06-30.states.source.png`.

For queue-backed local-source runs, the default queue output must say `issue launcher when: ready`, not `Prompt issuance gate (blocked)`, when a concrete supplied source path passes its gate. The agent instructions must lead with the source path and exact local commands:

- `npm run game:home-field:preflight-chibi-proof -- --source=<queue localSourceMode.sourcePath>`;
- `npm run game:home-field:archive-stale-chibi-proof -- thalla --source=<queue localSourceMode.sourcePath>`;
- `npm run game:home-field:stage-chibi-local-source -- --source=<queue localSourceMode.sourcePath>`.

The default `commands.preflight` and `commands.archiveStale` entries must be those local `--source` commands, not `--env-file` fallback commands. A different supplied complete `8x4` local state-sheet PNG outside `docs/reference/home-field/` must be passed explicitly with `--source` or recorded in the queue source path. The agent must preflight with the queue-owned `--source`, archive with the same `--source`, stage the source, verify/audit the derived reference proxy and staged state sheet, then continue through split, frame verification, candidate production, candidate validation, candidate palette audit, evidence, preview, and verdict. The final report must include the supplied source path/hash, archive/staging provenance, proxy derivation, audit verdicts, candidate folder, and a note that no app-facing PNG was overwritten.

`referenceInputs` are not active imagegen inputs in supplied local-source mode. The queue lists one mandatory second image in `styleReferences`. Staging derives a proxy locally after generation.

Inactive methods belong under `inactiveMethods` or `fallbacks` and are hidden from default output. Built-in imagegen flags, API fallback env rules, and the historical method gate for the exhausted built-in same-context reference-staging path must print only with `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof --show-fallbacks`. For current Thalla proof runs, that inactive built-in path remains exhausted after rollout `codex-019f1eb1-1027-7752-95cf-d4f37cb0041c`: it loaded all three old `referenceInputs` with `view_image`, immediately called built-in `image_gen` with those visible images explicitly named as references, saved/claimed the output file, and still failed with a `1448x1086` oversized turnaround, source-sprite blobs up to `249x332`, and `91` significant exact colors. Do not run that built-in path again unchanged.

Prompt issuance is gated too. Do not give a user a "new production-ready run" launcher prompt that is known to block. A queue item with a blocked or exhausted active status must carry a prompt policy, and the queue printer must expose and validate it. A queue item with a ready supplied source path must instead carry a ready prompt policy and put the concrete source path plus printed `--source` commands in the queue output, so the pasted launcher can remain minimal.

When a queue item is blocked by `sourceGate` and the user asks for another production-ready run, the queue output must also carry `sourceGateRecovery`: a copyable queue-only launcher plus required actions and success criteria. The recovery prompt must tell the next agent only to run the queue script and use the printed queue `SourceGate recovery production attempt` results, not the generic minimal launcher wording. The method-change instructions belong in the printed queue output, not in the pasted prompt: prefer creating or accepting a genuinely new authored complete `8x4` local state-sheet source outside `docs/reference`, save it under `.agent/home-field-workspace/supplied/`, use `--source=<new-source-png>` through preflight/archive/stage, and only then continue through audits, split, candidate production, evidence, preview, and verdict. A palette-cleanup/repair method is secondary: it must be explicit, evidence-backed, and labelled as candidate repair/diagnostic work unless visual review proves it clears the original source defects. When palette cleanup, quantization, resize, or chroma repair is used, visual review must compare the raw generated source, repaired source, final candidate, and game portrait; repair is not production readiness if it loses portrait likeness. Passing palette/count scripts alone is not production readiness, and neither is a source/candidate that passes mechanical gates while reading as an old monk, beige mascot pawn, elderly gnome, faceless mushroom token, skull-mask face, hollow pin-dot-eye mask, blank mask face, hard toy, flat icon, generic mascot, or cute generic anime/chibi character sheet instead of the canonical Thalla portrait identity. A candidate is also not production-ready merely because it is better than older rejected lineages; the visual gate must compare against the game portrait as an absolute target. For Thalla recovery, fail large glossy/white anime eyes, missing short white hair, brooch/medallion/clasp-like chest ornament, or a high-res polished turnaround normalized down to `512x256` without visual style approval. Do not upgrade `needs_regen` to `needs_review`, or flip visual fail checks to pass, from mechanical validators, palette/alpha/readability passes, or self-authored `needs_review` prose. If no replacement source already exists, the runner still must attempt the queued recovery path or report missing source-generation capability explicitly instead of treating the old blocker as completion. A clean blocker report is not production readiness; final handoff must say production-ready PNGs were not produced unless a new candidate exists and passes every listed gate.

### IG-2. A Chat-Visible Render Is Not A Pipeline Source

The pipeline requires a real PNG at a known filesystem path. A generated image that is only visible in chat is not enough.

Before generating chibi poses and during independent review, open the [visual reference](character-motion.html) and follow the [same-frame comparison](character-motion.md#visual-reference).

Follow docs/home-field-chibi-style-reference.md and style.chibiFit for all six field heroes. Use built-in image_gen locally without asking again. Open both with view_image, log both SHA-256 hashes and attach via referenced_image_paths in order. Game portrait first, then selected B.png with handheld lantern for Thalla or neutral A.png for everyone else. C.png guides expression only. Stop if either input is missing. No paid API or public writes. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B. After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames.

Record UTC start before rendering. Use referenced_image_paths with both inspected inputs in order. Omit num_last_images_to_include. Save returned PNG bytes to a unique .agent/home-field-workspace/supplied/<run>.png without overwriting, or claim the single identified fresh output with npm run game:home-field:claim-imagegen-output -- --since=<start-iso> --dest=.agent/home-field-workspace/supplied/<run>.png. Verify PNG decoding, dimensions and all 32 cells, compare SHA-256 of original and saved bytes (shasum -a 256), record prompt, time, path and hash. Stop on missing, ambiguous, mismatched or rejected output. A chat render alone is insufficient.

Do not report a generated asset as complete until the PNG exists at the documented repo path and the stage-specific verifier has passed. A filesystem path to a PNG under `docs/reference/home-field/` is reference material only. It is not a source-input method, not a proof source PNG, and not a substitute for actual reference-image binding in the generation call. Before generation use view_image on web/public/portraits/thalla/default.png. Record path, SHA-256 and visible identity anchors. Attach that portrait first via referenced_image_paths to built-in image_gen. Stop if viewing or attachment fails. Never guess or use text alone.

### IG-3. Preflight Must Be The First Expensive Gate

Run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` first. Use its SourceGate recovery production attempt when the recorded `localSourceMode.sourcePath` is blocked. Keep the original under `.agent/home-field-workspace/supplied/` and verify its SHA-256 against the saved bytes and exclusions. Pass the same fresh `--source` to preflight, archive and stage in order. Stop on failure. Verify and palette-audit the derived reference proxy and grouped sheet before split, then follow all candidate, evidence, preview, visual and verdict gates. Human approval remains separate.
For Thalla the queue check precedes source creation. Local preflight requires a saved file. Neither legacy flags nor credentials bypass it. Do not infer an env file or run reference probes.
Follow the [proportional grid checks](home-field-chibi-candidate-contract.md) for all supplied sheets. A 2:1 PNG with fractional cell pitch requires fully transparent guard pixels at all 32 cell edges before filtering. A failed hash is recorded independently of other attempts in the queue.

For supplied complete local state-sheet source runs, preflight should print whether the single local PNG is a complete `8x4` sheet with square cells. For queue-backed runs, use the queue-owned source path with `--source` for preflight, archive, and stage. A different supplied local state-sheet PNG must also use `--source` or a queue source-path update, never an ambient runtime override. After preflight and stale-file archive pass, use:

```bash
npm run game:home-field:stage-chibi-local-source -- --source=<queue localSourceMode.sourcePath>
```

Then verify and audit both the derived reference proxy and staged state sheet before splitting. Do not reinterpret this mode as permission to run reference imagegen, to reuse stale `.agent` files, or to treat `docs/reference/home-field/*.png` as proof sources.

Prompt issuance is source-hash gated. A supplied local `sourcePath` can make the queue ready only until that exact source hash fails a hard verifier, palette audit, or visual gate. After a failed source run, the queue must record a `sourceGate` with rollout, source hash, failed command, evidence counts, and next action; the default queue output must stop issuing a production launcher for that same hash. Preflight must reject a `--source` PNG whose sha256 matches a blocked `sourceGate`, even if the file exists and still has a complete `8x4` layout. Pass `--source` with a new authored complete `8x4` local source outside `docs/reference`. A palette-cleanup/repair method is allowed only as an explicit secondary candidate-repair method with manifest evidence and the same visual gates.

The queue must also record any repair lineage that already reached a `needs_regen` verdict, and any recovery source/candidate the user rejected for missing the required style read, in `sourceGateRecovery.exhaustedRepairSources`, including the source hash and candidate hash. This includes candidates that pass mechanical gates but are only relative improvements over older rejected lineages. The default queue printer and `preflight-chibi-proof -- --source=<png>` must reject those exhausted source hashes before archive/stage. A later repair attempt is valid only if it uses a stronger explicit method and produces source/candidate hashes not listed as exhausted. If portrait-guided capture is unavailable and the only available replacement source is an exhausted repair source, stop and report missing fresh authored-source capability instead of rerunning gates or committing the same verdict.

Do not evaluate a sourceGate-blocked run as "healthy" when the active user request was production-ready PNGs. It can be healthy queue behavior and still be an incomplete production attempt. The correct next handoff is either a blocker report, when the user asked only for diagnosis, or the queue-only `sourceGateRecovery.copyablePrompt`, when the user asked for another production-ready run. The receiving agent must then use the printed queue `SourceGate recovery production attempt` results for the actual new-source or repair-method workflow.

The same default-path rule applies to `npm run game:home-field:next -- --preset=chibi-proof` and `app/shared/home-field/RUN_CHIBI_PROOF_PROMPT.md`: their default Thalla local-source output must require B.png after the mandatory game portrait. Never run `chibi-reference-api-proof`, or regenerate a staged state sheet. They may show inactive method history only by pointing to the queue `--show-fallbacks` view or, for fallback tooling, by running `npm run game:home-field:next -- --preset=chibi-proof -- --show-fallbacks`.

The claim helper considers only files newer than `--since`, copies the newest bounded result, records source/destination hashes, and runs the matching chibi file verifier. Keep `game:home-field:find-imagegen-output` for the one diagnostic preflight probe only.

### IG-4. Candidate Work Stays Out Of App-Facing Paths

Generated candidates belong under `.agent/home-field-workspace/` until explicit human approval promotes them.

Do not write candidate imagegen output directly to:

```text
web/public/home-field/
```

Do not set `approved`, `accepted: true`, or any production-looking review state unless the user explicitly approves the asset.

### IG-5. Preserve Source Provenance

Every run must preserve enough evidence to explain where the asset came from:

- raw imagegen source path;
- processed candidate path;
- hashes recorded by the relevant evidence manifest;
- reference images used and their role;
- validation commands and outputs;
- preview/contact-sheet paths;
- recovered validation failures and recovery actions.

Rejected source images and candidates are negative examples. Archive them under `.agent/home-field-workspace/rejected/` when the workflow says to clear the live workspace; do not delete them as a way to make the evidence simpler.

For Thalla chibi proof reruns, use `npm run game:home-field:archive-stale-chibi-proof -- thalla --source=<new-source-png>` instead of ad hoc `rg`, `find`, or shell moves. The helper reruns preflight with the same explicit source and moves only the documented live reference, raw, and candidate paths after preflight passes.

### IG-6. Prompt For Runtime Assets, Not Pretty Standalone Pictures

Imagegen prompts must describe the final runtime role, not only the subject.

Every Home Field prompt must include, directly or by a referenced contract:

- final in-game footprint and scale;
- camera/view angle;
- alpha/background rule;
- anchor or footing expectation;
- shadow policy;
- allowed post-processing;
- scene-composition context;
- required style/canon references;
- explicit negative examples when previous runs failed.

If the player will see a prop at `52px` or `64px`, design for that size. Extra source pixels are for cleaner processing, not extra tiny detail.

### IG-7. Use Cohesive Source Groups For Related Tiles Or States

When assets must match as a set, prefer one coherent source image that can be split or cropped over independent imagegen calls.

Examples:

- terrain families should come from one shared meadow/path source when the tiles must tile or blend together;
- same-character state tiles must come from one coherent grouped state sheet;
- reference sheets are allowed for consistency, but must not be sliced into production frames unless the family contract explicitly allows it.
- when a human supplies a complete grouped `8x4` state sheet for the current Thalla proof, deterministic staging and reference-proxy derivation are allowed because they preserve provenance from that source and avoid another blocked imagegen attempt.

Independent per-tile generation is allowed only when the family contract permits it or the user explicitly asks for diagnostics.

### IG-8. Deterministic Processing May Clean, Not Author

Allowed deterministic processing is limited to the asset family contract. By default it may:

- crop or fit to the target canvas;
- remove chroma-key or alpha fringe;
- normalize transparent padding;
- resize with the required scaling mode;
- assemble split/cropped pieces into the candidate format.

It must not create new art, change identity, synthesize pose/motion, repaint style, add shadows, add missing body parts, or turn a failed imagegen source into a fake fresh candidate.

### IG-9. Runtime Readiness Is A Gate

A generated source is not ready because it looks good in isolation. A Home Field candidate must prove:

- complete, unclipped raw source;
- clean alpha or compatible terrain edges;
- stable anchor/footing;
- correct shadow policy;
- readable mobile footprint;
- composed mobile and desktop scene fit;
- candidate evidence manifest with the relevant hashes and source chain.

Mechanical validation is necessary but not sufficient. The composed field preview is the primary visual review surface.

### IG-10. Separate Roles For Generation And Approval

The role that generates an image must not be the same role that approves it.

When sub-agents are available:

- contract/prompt reviewer checks requirements before imagegen;
- imagegen worker generates only inside a context with confirmed file-output capture;
- producer/validator builds candidate files and evidence;
- visual critic reviews from composed scene evidence;
- handoff/orchestrator reports verdict, evidence, and remaining blockers.

Sub-agents are useful for review and validation, but do not assume a sub-agent can run built-in imagegen or recover its output unless that exact agent context has proven discoverable PNG output.

### IG-11. Handoff Must Report Reality, Not Just The Final Pass

Final handoff must include:

- generated asset IDs and verdicts;
- exact validation commands and pass/fail;
- candidate folder and evidence manifest paths;
- contact/readability/alpha/composed preview paths as applicable;
- any recovered validator failure with failed command, recovery action, and final passing command/log;
- whether app-facing files were untouched or explicitly promoted.

If the run is blocked by image-output capture, say that. Do not describe it as an imagegen style failure.

## Family-Specific Notes

### Transparent candidates · ART-Q

Use transparent_background: true for every new character sheet and retry. Require genuine RGBA transparency in margins and gaps, no matte or chroma backdrop. This applies to production, exploratory, field and duel sheets. Reject opaque results. The fallback below applies only to other assets or legacy inputs.

For new isolated Home Field cutouts (buildings, lanterns, foliage, small objects, effect layers and exploratory character sheets) request built-in Imagegen with `transparent_background: true` first. Retain the original PNG and alpha. Keep terrain opaque and repeatable. A silhouette must work without the renderer's light and ground shadow. Use the reviewed positive references and include this prompt constraint:

> Genuine RGBA transparency, no white or black matte, no chroma backdrop, no checkerboard, no baked ground shadow. Keep the whole silhouette, natural partially covered edge pixels and a continuous outline. Leave clear padding on each side. Preserve proportions, scale and the ground anchor across poses.

Verify actual pixel data. Report alpha 0, near-transparent 1–7, intermediate and opaque coverage. Inspect exterior, holes and feet separately. A few nearly transparent pixels far from the object should not set the crop. Do not silently threshold the whole silhouette or quantize away coverage. Keep the original art palette distinct from RGB samples created by edge antialiasing. Preserve aspect ratio, resize with premultiplied alpha, use a single scale for all poses and align feet without trimming the lantern, ears or hair. Use chroma key only for a documented fallback or an existing keyed source. Remove spill before resizing. A previous magenta-spill check alone cannot certify light fringes.

Review matte black, white, dark green, light grass and the actual meadow at normal size. Inspect 2× and 4× details and repeat at DPR 1/2, recording backing-buffer size. For an animated sheet check all cells, idle and motion in four directions, varying ground contrast and matching blink overlays. Record evidence at the same visible height. Compare the same input at several resolutions before drawing conclusions about generation. See [ART-Q results](../.agent/tasks/art-q/evidence.md).

These are candidate rules. The production chibi queue, locked 64px runtime frames, approved hashes and release gates still apply until a separate reviewed migration. For the next Thalla quality comparison start with candidate C at 128 and keep B128 as a control. Do not insert a 128px sheet into a 64px atlas.

### Terrain

Terrain source images must be quiet, repeatable, and authored for tile assembly. Shared-source crops are preferred for families that must blend together. Do not bake props, paths, UI, text, horizon lines, or focal objects into base grass tiles.

### Opaque Scenes

For full-screen backgrounds, including a painted approach to an entrance, use [environment art direction](environment-art-direction.md) and the location card. Preserve the reference roles, cumulative decisions and open questions across runs. Supply the primary viewport, crop behavior, player footprint, HUD clearance, full-bleed opaque background and baked environment lighting to the prompt. Keep UI and actors separate. Test a single study before expanding a changed direction. Compare against source and crops through [environment review](home-field-agent-flow.md#environment-review). A concept comparison alone cannot establish IG-9 readiness.

### Props And Entrances

Object-layer assets need transparent backgrounds, broad silhouettes, safe visible padding, bottom-center anchors, and no baked shadows unless the family contract explicitly requires one.

### Chibi

Active-roster chibi candidates must follow `docs/home-field-chibi-candidate-contract.md`. The current proof is `thalla` only, candidate-only, with a derived non-production reference proxy and one coherent grouped `8x4` state sheet split into 32 character-only frames. The grouped sheet must author idle bob and walk motion; post-split processing may not synthesize animation. Character-only means no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked shadows, floor/background pieces, or other non-character components outside the main sprite body. Generate chibis with a deliberately small sprite palette: prefer `12-18` artist-visible colors and stay under `20`, excluding transparency and chroma-key.

Run the palette audit helper on each chibi proof stage before treating palette discipline as reviewed:

```bash
npm run game:home-field:palette-audit -- <png> --out=<review-json> --swatch=<review-swatch.png> --fail-on-bloat
```

For current Thalla proof runs, the required evidence filenames are `thalla-reference-palette-audit.json`, `thalla-state-sheet-palette-audit.json`, and `thalla-candidate-palette-audit.json`, each with the matching `*-palette-swatch.png` under `.agent/home-field-workspace/review/`. `candidate-evidence.manifest.json` requires these artifacts for chibi candidates and checks their `source.sha256` values against the current reference, grouped state sheet, and candidate PNG so stale palette reports cannot satisfy the gate.

Before running `npm run game:home-field:record-chibi-verdict`, regenerate candidate evidence with `HOME_FIELD_CANDIDATE_ROOT=.agent/home-field-workspace/candidates/chibi-active-roster/latest HOME_FIELD_CANDIDATE_IDS=thalla npm run game:home-field:candidate-evidence`. The verdict helper intentionally refuses the default `.agent/home-field-workspace/review/candidate-evidence.manifest.json` when its `candidateRoot` is not that canonical candidate root or when it contains `tmp/` candidate paths. Prefer `--reason-stdin` or `--reason=<text>` for the visual-critic reason so verdict recording does not depend on an ignored scratch file being created under the correct repo root.

For the Thalla sprite-box reference, `npm run game:home-field:verify-chibi-proof-files -- --reference` also checks source-sprite occupancy: after excluding transparency and hot-magenta background pixels, each major visible character blob must fit within the verifier's `128x128px` tolerance for the `96x96` source-sprite box contract. A large canvas with high empty-magenta coverage still fails if the characters are enlarged showcase-turnaround figures.

If palette cleanup or external palette-aware tools are used, treat them as diagnostic or candidate-repair experiments only. Follow `docs/home-field-chibi-palette-cleanup-research.md`: palette improvement does not approve a chibi that still fails shoulder mushrooms, eye scale, ornament, source-sprite occupancy, or composed field-sprite style. Palette repair must include pre/post visual comparison of the raw generated source, repaired source, final candidate, and game portrait, and the verdict reason must say whether charm survived palette repair. A repaired candidate that preserves blocked-source visual defects or flattens the portrait identity into a hard toy, flat icon, or generic mascot must be recorded as `needs_regen`, even when the palette audits and mechanical validators pass.

## Update Rule

When an imagegen requirement changes, update every surface agents will actually read:

- this document;
- the family-specific contract;
- run launcher prompt;
- generated prompt JSON/output helpers;
- validators or evidence helpers if behavior changed;
- tests that pin the helper output.

Do not rely on a prose-only change when a runnable helper still prints the old rule.

### Thalla direction recovery

Use the [direction panels](home-field-chibi-candidate-contract.md#direction-panels) for fresh Thalla recovery. The printed panel prompt defines the artist canvas. The complete 8×4 sheet is the subsequent packing and validation contract. Keep both portrait references and record all original bytes separately. Do not copy the full-sheet export constraints into an individual panel prompt.
