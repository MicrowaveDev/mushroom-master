# Home Field Agent Flow

Date: 2026-05-23

This workflow prevents one agent from generating, validating, and approving its own Home Field art. Use it for terrain generation runs, starting with the grass-family batch. For the broader runtime-readiness plan, follow [`docs/home-field-runtime-asset-contract-plan.md`](home-field-runtime-asset-contract-plan.md) alongside this flow.

## Core Rule

No single role may both create an image and approve it. Generation, mechanical validation, and visual review are separate stages.

Before any Home Field imagegen run, read [`docs/home-field-imagegen-requirements.md`](home-field-imagegen-requirements.md). It is the shared imagegen contract for file-output gating, candidate isolation, provenance, prompt content, runtime-readiness evidence, prompt-issuance gates, and handoff shape. Family-specific docs add stricter rules. If the target family has a preflight command, run it before spawning generation/review sub-agents or reading the full reference stack; a failed preflight is a clean stop before archive. Do not give the user a fresh production-run prompt that is known to hit a blocked queue item unless the prompt also supplies or points to a concrete allowed unblock input. For the current Thalla queue item, the rejected historical source is recorded in the queue JSON `generationContract.stateSheet.localSourceMode.sourcePath`; use the queue-printed `--source` commands for preflight/archive/stage. A different supplied local state-sheet PNG must be passed explicitly with `--source` or recorded in the queue source path.

If the environment supports sub-agents, assign Prompt/Contract Reviewer, Imagegen Worker, Producer/Validation Worker, and Visual Critic as separate agents. A single read-only sidecar is not enough for a generation run. Follow docs/home-field-chibi-style-reference.md and style.chibiFit for all six field heroes. Use built-in image_gen locally without asking again. Open both with view_image, log both SHA-256 hashes and attach via referenced_image_paths in order. Game portrait first, then selected B.png with handheld lantern for Thalla or neutral A.png for everyone else. C.png guides expression only. Stop if either input is missing. No paid API or public writes. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B. After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames.

When using the multi-agent tool, use the known-good call shape only:

```json
{"agent_type":"explorer","message":"<bounded role, read/write scope, exact completion condition>"}
```

Do not pass `fork_context` or mixed `message`/`items` payloads; those have caused avoidable retries in prior Home Field runs.

## Roles

| Role | May read | May write | Must not do |
| --- | --- | --- | --- |
| Orchestrator | Workflow docs, command output, final reports | Commit and push approved candidate-batch changes | Generate images, approve art by itself, skip stop gates |
| Prompt/Contract Reviewer | Assets, prompts, style anchor, tileset contract, runtime asset contract, rerun output | Nothing | Generate images, edit manifests, approve art |
| Imagegen Worker | Prompt blocks and style anchor | Raw PNGs under `.agent/home-field-workspace/raw/` | Edit app PNGs directly, edit JSON/docs, approve art |
| Producer/Validation Worker | Raw files, manifest, command output | Candidate PNGs under `.agent/home-field-workspace/candidates/`; generated local review sheets | Hand-edit PNGs, change contracts, overwrite app-facing PNGs before human approval, approve art |
| Visual Critic | Final candidate evidence manifest, contact sheet, adjacency sheet, clean preview screenshots | `docs/home-field-asset-review.json` verdict/check rows for the active batch only | Start before final evidence exists, set `approved` or `accepted: true` without explicit human approval |

For chibi runs, the Prompt/Contract Reviewer must state a palette plan before the Imagegen Worker starts: `12-18` artist-visible colors, fewer than `20` total design colors, transparency excluded, and shared hair/outfit/skin/gold ramps instead of many near-duplicate local shades. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B. State the status-simplification plan: Thalla's authority reads through shoulder fans, outfit blocks, posture, and `1-2` flat mycelium/spore marks only, not royal/regalia wording, crown jewels, forehead gems, brooches, medallions, pendants, jewelry-like cap crests, gold filigree, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, or repeated gold badges. This is a run note/checkpoint, not a new PNG artifact.

## Environment Review

For [full-scene studies](environment-art-direction.md) the Visual Critic also reads the location card and original references. Before expanding a pilot, provide the critic with neutral candidate IDs and originals, without the author's ranking. Record the first reading before revealing the intended answer. What place is this, which route invites entry, and what suggests scale?

Then compare the candidate, assigned references, actual prompt and current owner decisions. Check inside/outside continuity, supports, fungal anatomy, repeated motifs, unjustified ornament, light sources, material wear and unrequested changes. Inspect the full image and target crops for character footing and HUD conflicts. Use [the local viewer](environment-review.html) for framing only. For each issue identify its location, the lost reference detail, the smallest repair and what to recheck.

Return study notes to the coordinator. Keep preliminary findings separate from the final evidence review and registry. A recurring rejected feature calls for correction before expanding the series. If independent review is unavailable, disclose the gap and leave approval pending. Retain IG-9 through IG-11 for release candidates. Only the owner can approve art.

## Minimal Production Scene Gate

When the goal is a production-looking Home Field v1, use [`docs/home-field-minimal-production-plan.md`](home-field-minimal-production-plan.md) instead of running isolated asset-family polishing. The run target is one coherent composed field candidate with quiet grass, entrances, a few props, and Thalla at correct field scale.

The primary acceptance evidence is the clean composed scene:

```bash
npm run game:home-field:preview -- --scope=combined
```

The Visual Critic must review `.agent/home-field-workspace/review/home-field-candidate-mobile-clean.png` and `.agent/home-field-workspace/review/home-field-candidate-desktop-clean.png` before treating contact sheets as supporting evidence. If those screenshots show visible square terrain cells, pasted path bands, mismatched prop scale, wrong chibi camera, or mixed renderer styles, the candidate fails even when mechanical validators pass.

Path is optional for this v1 gate. If the shared-source path family fails to blend into the grass baseline twice, defer path and continue with a grass-first scene plus destination/entrance placement rather than extending the run.

## Grass-First Gate

The next tile generation run is limited to:

- `grass_base_01`
- `grass_base_02`
- `grass_flowers_01`

`npm run game:home-field:next -- --preset=terrain-grass` is the gated first-pass queue. Once a grass candidate is marked `needs_review`, that command can block to prevent accidental continuation for grass-only terrain runs. For the minimal production scene plan, grass is a checkpoint rather than a final stop: continue into path, object-layer, and Thalla work only after the clean grass preview is usable.

For intentional grass-family reruns, use the shared-source queue:

```bash
npm run game:home-field:next -- --family=grass
```

That command emits one shared meadow-source prompt for the three grass rows. The Imagegen Worker must generate a larger continuous meadow/pattern context and save only `.agent/home-field-workspace/raw/grass_family_meadow.source.png`. The Producer/Validation Worker then runs:

```bash
npm run game:home-field:produce-family -- --family=grass --candidate
```

Do not generate or save separate per-tile raw PNGs for this grass batch. The family producer crops coordinated nearby regions from the same source and normalizes crop average color/value so `grass_base_01`, `grass_base_02`, and `grass_flowers_01` share lighting, brushwork, and value range. Candidate mode writes to `.agent/home-field-workspace/candidates/grass-family/latest/`; it must not overwrite `web/public/home-field/terrain/` before explicit human approval.

The default crop plan is `tight-center`. If visual review still shows square value boundaries, the Producer/Validation Worker may rerun the same raw source with `--plan=lower-band` or `--plan=upper-band`. If those still show visible columns, use `--plan=unified-base`; that fallback keeps all tile edges from one quiet crop and blends variations only inside the tile. If the source itself has broad bands or noisy tile edges, use `--plan=flat-minimal` for the fastest production-safe grass baseline: source-paletted simple grass with uniform edges and tiny interior marks. Regenerate evidence and let the Visual Critic choose the best non-approved candidate before commit. Do not commit multiple crop-plan attempts.

Grass-only terrain runs must stop after these three candidates are produced and reviewed. Minimal production scene runs may proceed into path/landing, props, entrances, and Thalla after the grass baseline is selected as usable for the current candidate.

## Path And Edge Family Gate

After the grass family is human-approved or explicitly selected as the active candidate baseline, path and edge terrain must be generated as terrain-family candidates, not app-facing PNGs. For the minimal production scene plan, "selected" can mean selected as the temporary candidate baseline for this run; it does not mean production approval.

Use the family queues:

```bash
npm run game:home-field:next -- --family=path
npm run game:home-field:next -- --preset=terrain-edge
```

`rerun-path-family` emits one shared-source prompt for the path family. The Imagegen Worker must generate only `.agent/home-field-workspace/raw/path_family_strip.source.png`, not separate per-tile raw PNGs. The Producer/Validation Worker then runs:

```bash
npm run game:home-field:produce-family -- --family=path --candidate
```

The path producer crops the west end, straight path, glow path, east end, and destination landing from the same source so camera, dirt band, palette, and brushwork stay locked. Do not use independent per-tile path imagegen unless this shared-source path fails technically and the user explicitly asks for diagnostics.

`rerun-edge-family` still prints candidate-safe per-tile prompts and producer commands that write under `.agent/home-field-workspace/candidates/terrain-family/latest/`. Do not use plain `game:home-field:produce` for path or edge reruns before human approval.

Required path-family scope:

- `path_h_end_w`
- `path_dirt_straight`
- `path_spore_glow`
- `path_h_end_e`
- `path_destination_row`

If the path family is deferred after two failed blend attempts, mark `path_h_end_w`, `path_dirt_straight`, `path_spore_glow`, and `path_h_end_e` as deferred or `needs_regen` in review notes. `path_destination_row` may remain in scope as a subtle destination landing only if it blends into the grass and entrance placement; otherwise defer it with the rest of the path family. When path is deferred, run terrain evidence only for the grass IDs plus any retained `path_destination_row` candidate.

For grass-first scene proof with path deferred, run the clean preview with `HOME_FIELD_DEFER_PATH=1`. This routes the path public URLs to the current grass-family candidate only inside the Playwright candidate preview; it does not change the map or app-facing assets.

Required edge-family scope:

- `edge_roots_01`
- `edge_moss_rocks_01`
- `edge_left_forest_01`
- `edge_right_forest_01`

The Visual Critic must review each family as one set. A path family fails if the dirt band, glow band, end fades, or destination landing use different camera, palette, edge values, or Y-band reads. An edge family fails if side stacks feel like unrelated forest strips, cropped full scenes, or a different zoom level from the grass/path baseline.

The Visual Critic must wait until the Producer/Validation Worker has passed every required command for the current raw source hash and has regenerated the candidate evidence manifest. If the producer regenerates the shared source after a failed check, any earlier visual verdict is stale and must be redone from the latest contact sheet, adjacency sheet, evidence manifest, and mobile/desktop clean previews.

Minimum evidence:

```bash
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest npm run game:home-field:validate -- --ids=<family_ids> --check-files --check-connectors --check-review
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest npm run game:home-field:validate -- --ids=<family_ids> --check-files --check-edge-profiles --check-family-cohesion
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest npm run game:home-field:sheet
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest npm run game:home-field:adjacency
HOME_FIELD_CANDIDATE_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest HOME_FIELD_CANDIDATE_IDS=<family_ids> npm run game:home-field:candidate-evidence
HOME_FIELD_CANDIDATE_ROOT=.agent/home-field-workspace/candidates/terrain-family/latest HOME_FIELD_CANDIDATE_IDS=<family_ids> npm run game:home-field:preview -- --scope=terrain
```

Before any production approval, run the combined scene proof:

```bash
npm run game:home-field:preview -- --scope=combined
```

Use `HOME_FIELD_CANDIDATE_ROOTS` and `HOME_FIELD_CANDIDATE_IDS` if the latest accepted candidate folders differ from the defaults.

Before path promotion specifically, inspect the path candidate together with the current grass candidate/baseline in `game:home-field:preview -- --scope=combined`. A path family can be internally coherent and still fail production if the path tiles look pasted onto the grass field.

## Object-Layer Candidate Gate

For prop/exit review runs, use the generic candidate producer instead of the promotion producer. The same object-layer candidate root may contain both `props/` and `exits/` app-path subfolders, matching each asset's manifest output path.

```bash
OBJECT_IDS=bush_cluster_dark_01,bush_cluster_light_01,leaf_sprout_01,mushroom_cluster_small_amber,mushroom_cluster_small_violet,mushroom_cap_red_spotted,fallen_branch_mycelium,arena_mushroom_arch,journey_gate_under_construction
npm run game:home-field:produce -- --scope=objects --candidate -- ${OBJECT_IDS//,/ } --resize --chroma-key=#ff00ff
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:validate -- --ids=$OBJECT_IDS --check-files --check-review
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:validate -- --ids=$OBJECT_IDS --check-files --check-alpha-halo
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:validate -- --ids=$OBJECT_IDS --check-files --check-readability
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:validate -- --ids=$OBJECT_IDS --check-files --check-runtime-readiness
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:sheet
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:mobile-readability-sheet -- --ids=$OBJECT_IDS
HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/object-layer/latest npm run game:home-field:alpha-sheet -- --ids=$OBJECT_IDS
HOME_FIELD_CANDIDATE_ROOT=.agent/home-field-workspace/candidates/object-layer/latest HOME_FIELD_CANDIDATE_IDS=$OBJECT_IDS npm run game:home-field:preview -- --scope=objects
```

This writes candidate PNGs under `.agent/home-field-workspace/candidates/object-layer/latest/web/public/home-field/` using each asset's normal app-facing subfolder (`props/`, `exits/`, and so on), and uses route interception for `/home-field-preview?debug=0`, so app-facing PNGs remain untouched before human approval. If a run covers a different prop/exit set, pass `--candidate-root=<dir>` to `game:home-field:produce` and set `HOME_FIELD_CANDIDATE_IDS` / `HOME_FIELD_CANDIDATE_ROOT` when running the candidate preview spec.

## Active-Roster Chibi Candidate Gate

For active-roster chibi runs, follow [`docs/home-field-chibi-candidate-contract.md`](home-field-chibi-candidate-contract.md). The first scoped proof id is:

- `thalla`

This batch is candidate-only. Do not overwrite `web/public/home-field/characters/*/spritesheet.png`, do not mark rows approved, and do not set `accepted: true`.

Stage 1 is not a full-animation polish run, but it now uses the full runtime sheet shape so the proof can catch style drift across real idle/walk states. Assemble one coherent `8x4` grouped state sheet from the [direction panels](#thalla--directional-recovery-after-a-rejected-sheet), split it into `32` canonical raw frame slots, and compose the locked `512 x 256` runtime sheet from those chunks. Idle columns `0-1` must be a real normal-to-little-bob pair in the grouped sheet itself. Walk columns `2-7` should target `4` meaningful poses with optional holds/in-betweens, and at least `3` unique walk frames per direction must survive validation.

Run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` first. Use its SourceGate recovery production attempt when the recorded `localSourceMode.sourcePath` is blocked. Keep the original under `.agent/home-field-workspace/supplied/` and verify its SHA-256 against the saved bytes and exclusions. Pass the same fresh `--source` to preflight, archive and stage in order. Stop on failure. Verify and palette-audit the derived reference proxy and grouped sheet before split, then follow all candidate, evidence, preview, visual and verdict gates. Human approval remains separate.

Skip reference generation. The exhausted same-context reference method remains blocked.

For Stage 1, ignore the legacy single manifest `sourcePath` (`.agent/home-field-workspace/raw/thalla_chibi.source.png`) as a production raw input. It is not sufficient for this contract. The producer must consume the isolated raw frame files named in `docs/home-field-chibi-candidate-contract.md`.

For current same-character chibi candidates, final raw frames should come from one coherent grouped `8x4` source sheet, not from 32 separate imagegen calls. The splitter must produce isolated transparent `64x64` raw frame chunks; the grouped source sheet itself may be a larger proportional image when split with `--resize`. The grouped state sheet is also the source of truth for pose and motion: idle bob/squish and walk poses must already exist in that image. Post-split deterministic processing may clean alpha/chroma fringe, crop, and resize only; it must not synthesize motion by shifting frames or alter pose, silhouette, style, or identity. The Visual Critic must fail `sourceFrameIsolationCheck`, `sheetMappingCheck`, and `stageContractCheck` if any split raw image contains multiple sprites, borders, a background, detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, stray specks, cropped sheet artifacts, missing idle bob, or post-split pose/motion edits. A sprite-box reference sheet must not be treated as the final production source.

Use smooth `--resize` for production chibi candidates generated from larger isolated frames. Do not use `--resize-nearest`; hard pixel stair-steps and crisp pixel-sprite edges are style failures for the hand-drawn Home Field chibi target.

The Stage 1 camera target is an elevated top-down 2.5D hub sprite: show some top of the head, keep feet/base planted on the map, and avoid straight-on portrait-sticker or fashion-pose reads. Detail must be aggressively budgeted for mobile: broad shapes, `2-3` main color regions, `1-2` gold mycelium/spore marks, tiny facial features only, and no ornate filigree or particle halo.

Palette checkpoint: before creating the grouped sheet, the Imagegen Worker should be operating from the explicit palette plan above. Stop at the reference gate if the turnaround already looks like a soft illustration palette, uses many cream/beige/blush/gold micro-tones, or appears to exceed roughly `20` visible design colors. Also stop if the palette rule has been overcorrected into hard pixel art, clean vector/cel icon art, a large flat anime/fashion/showcase turnaround, a cute-but-generic anime/chibi character sheet, quadrant-filling character art, glossy anime eyes, large white eye shines, eyelashes, missing short white hair, earrings/jewelry styling, royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, clasps, jewelry-like cap crests, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, collar jewels, repeated gold badges, a tiny uniform mascot/token read, or a cold "exactly 16 swatches" exercise that loses the selected concept’s expression. Review the final grouped state sheet and composed candidate the same way. Use `game:home-field:palette-audit` to generate JSON and swatch evidence, but keep the decision visual: raw unique-RGBA count after antialiasing or resize is diagnostic only. If palette bloat, palette overcorrection, generic anime styling, cap-hair drift, glossy-eye drift, status-ornament drift, relative-improvement-only style recovery, or high-res polished turnaround normalization drift is visible, the Visual Critic must fail `styleCohesionCheck` and `stageContractCheck`, set `verdict: "needs_regen"`, and name the palette/style failure in `reason`.

Required Thalla palette evidence commands:

```bash
npm run game:home-field:palette-audit -- .agent/home-field-workspace/reference/thalla_chibi_turnaround.reference.png --out=.agent/home-field-workspace/review/thalla-reference-palette-audit.json --swatch=.agent/home-field-workspace/review/thalla-reference-palette-swatch.png --fail-on-bloat
npm run game:home-field:palette-audit -- .agent/home-field-workspace/raw/thalla_chibi.states.source.png --out=.agent/home-field-workspace/review/thalla-state-sheet-palette-audit.json --swatch=.agent/home-field-workspace/review/thalla-state-sheet-palette-swatch.png --fail-on-bloat
npm run game:home-field:palette-audit -- .agent/home-field-workspace/candidates/chibi-active-roster/latest/web/public/home-field/characters/thalla/spritesheet.png --out=.agent/home-field-workspace/review/thalla-candidate-palette-audit.json --swatch=.agent/home-field-workspace/review/thalla-candidate-palette-swatch.png --fail-on-bloat
```

For chibi candidates, `candidate-evidence.manifest.json` must bind those audit JSON files and swatches and verify each audit's `source.sha256` against the current PNG; if they are missing or stale, regenerate the palette audits before visual review.

For palette tooling and cleanup experiments, read [`docs/home-field-chibi-palette-cleanup-research.md`](home-field-chibi-palette-cleanup-research.md). A Retro/Tetro-style cleanup or deterministic palette remap may be useful for diagnostics, but it must not be promoted to candidate evidence unless the same visual gate passes. Palette cleanup cannot excuse loss of short white hair, glossy anime eyes, ornamental status details, or large turnaround composition.

If two exact-prompt image-guided reference attempts fail the same palette/style/status-ornament gate, stop and report the repeated reference-gate blocker instead of spending more blind retries. A third attempt is allowed only after the persisted prompt/helper changes or the user explicitly asks to try anyway. Before generation use view_image on web/public/portraits/thalla/default.png. Record path, SHA-256 and visible identity anchors. Attach that portrait first via referenced_image_paths to built-in image_gen. Stop if viewing or attachment fails. Never guess or use text alone.

For same-design sketches, follow the [reviewed pose map](arena-plan.md#pose-map). Assign the default stance and useful gestures in review. Escalate a design change to the owner. This does not grant approval to ship a sheet.

For the minimal production-candidate plan, after Thalla passes review, expand only to `lomie` if the composed scene still needs a second chibi; stop there. Full-roster expansion to `lomie`, `axilin`, `kirt`, and `dalamar` belongs to a later non-minimal stage. For parallel concept studies see [ART-SIX](arena-plan.md#art-six). Use the [Morra brief](characters/morra.md) and current portrait for `morra`. Production sheets still require selection and review.

Review evidence for this batch should live under:

- `.agent/home-field-workspace/candidates/chibi-active-roster/latest/`
- `.agent/home-field-workspace/review/contact-sheet.png`
- `.agent/home-field-workspace/review/mobile-readability-sheet.png`
- `.agent/home-field-workspace/review/thalla-reference-palette-audit.json`
- `.agent/home-field-workspace/review/thalla-reference-palette-swatch.png`
- `.agent/home-field-workspace/review/thalla-state-sheet-palette-audit.json`
- `.agent/home-field-workspace/review/thalla-state-sheet-palette-swatch.png`
- `.agent/home-field-workspace/review/thalla-candidate-palette-audit.json`
- `.agent/home-field-workspace/review/thalla-candidate-palette-swatch.png`
- `.agent/home-field-workspace/review/home-field-candidate-mobile-clean.png`
- `.agent/home-field-workspace/review/home-field-candidate-desktop-clean.png`

The Visual Critic updates only the scoped character rows in `docs/home-field-asset-review.json`; for Stage 1, that means `thalla` only.

## Scene Target Gate

The target is not an isolated grass texture. The final composed field should read like a polished game-hub screenshot: chibi mushroom-elf avatars standing on a soft green meadow, with chunky dark-ink foliage, vines, flowers, mushrooms, exits, and props framing the walkable area on object layers.

Before any terrain, prop, exit, effect, or chibi generation, follow [`docs/home-field-imagegen-requirements.md`](home-field-imagegen-requirements.md), [`docs/home-field-scale-contract.md`](home-field-scale-contract.md), and the implementation plan in [`docs/home-field-runtime-asset-contract-plan.md`](home-field-runtime-asset-contract-plan.md). The source canvas size is not the visual footprint: `256x256` props should not fill the whole source canvas unless they are terrain, and larger source sizes are for cleaner alpha/cropping rather than extra tiny detail. Reject any batch where assets look like different zoom levels, camera angles, renderers, or lighting setups in the same Home Field preview.

For the grass batch, this means:

- grass must be quiet enough that 64px chibi feet and shadows stay readable;
- tiny grass strokes and yellow-green marks are accents only, not a texture carpet;
- flowers and strong foliage shapes belong mostly on object-layer props, not base terrain;
- the three grass tiles must look like crops from the same meadow source, not unrelated imagegen outputs;
- the clean preview must feel like a usable stage for characters, even before the real chibi sprites are replaced.

## Required Evidence

Before any grass candidate can be considered for human approval, the run must produce:

- `HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:validate -- --ids=grass_base_01,grass_base_02,grass_flowers_01 --check-files --check-connectors --check-review`
- `HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:sheet`
- `HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:grass-family-sheet`
- `HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:adjacency`
- `HOME_FIELD_CANDIDATE_ROOT=.agent/home-field-workspace/candidates/grass-family/latest HOME_FIELD_CANDIDATE_IDS=grass_base_01,grass_base_02,grass_flowers_01 npm run game:home-field:candidate-evidence`
- `npm run game:home-field:preview -- --scope=grass`

Review evidence lives locally under:

- `.agent/home-field-workspace/candidates/grass-family/latest/`
- `.agent/home-field-workspace/review/contact-sheet.png`
- `.agent/home-field-workspace/review/grass-family-sheet.png`
- `.agent/home-field-workspace/review/adjacency-sheet.png`
- `.agent/home-field-workspace/review/home-field-candidate-mobile-clean.png`
- `.agent/home-field-workspace/review/home-field-candidate-desktop-clean.png`
- `.agent/tasks/telegram-autobattler-v1/raw/screenshots/home-field-preview/` after human-approved promotion

Do not commit `.agent` review artifacts.

Run `game:home-field:preview -- --scope=grass` before visual review. It uses Playwright route interception to render `/home-field-preview?debug=0` with the candidate grass PNGs from `.agent/home-field-workspace/candidates/grass-family/latest/`, without promoting or overwriting app-facing PNGs. The app-facing clean preview screenshots under `.agent/tasks/...` remain post-promotion proof.

Run `game:home-field:preview -- --scope=objects` for the foliage micro-batch. It uses the same clean preview screenshot paths, but routes `bush_cluster_dark_01`, `bush_cluster_light_01`, and `leaf_sprout_01` from `.agent/home-field-workspace/candidates/object-layer/latest/`.

## Review JSON Rules

The Visual Critic updates only the active batch rows in `docs/home-field-asset-review.json`. It must refresh every required check field for each active row, not only the prose `reason`.

Required fields:

- `repeatCheck`
- `connectorCheck`
- `cleanPreviewCheck`
- `sceneFitCheck`
- `familyCohesionCheck`
- `styleCohesionCheck`
- `alphaCheck`
- `scaleCheck`
- `verdict`
- `accepted`
- `reason`

Recommended evidence fields before any human approval:

- `candidateRoot`
- `candidateEvidenceManifest`
- `candidateSha256`
- `rawSourceSha256`
- `mobileScreenshotSha256`
- `desktopScreenshotSha256`

For chibi Stage 1 candidates, `candidateEvidenceManifest` must bind more than the composed candidate sheet. It must include the non-production sprite-box reference, the grouped `8x4` state sheet as `rawSource`, and the 32 split frame files with a frame-set hash. In supplied complete local state-sheet mode, the non-production reference may be the deterministic proxy derived by `npm run game:home-field:stage-chibi-local-source`, and the handoff must include `.agent/home-field-workspace/review/thalla-local-state-sheet-source.manifest.json` with the supplied source hash. A chibi manifest with `rawSource: null` is incomplete evidence and must be regenerated before visual review.

For chibi palette failures, do not add a separate review field. Record the failure through existing checks: `styleCohesionCheck: "fail"` for soft/illustration-palette drift and `stageContractCheck: "fail"` when the candidate misses the documented `<20` visible design-color contract. The `reason` must say whether the palette problem was already present in the reference, emerged in the grouped state sheet, or only became obvious in the composed mobile/desktop preview.

Allowed non-human verdicts:

- `needs_review`
- `needs_regen`
- `rejected`

Human-only approval:

- `verdict: "approved"`
- `accepted: true`

An approved row must have all checks set to `pass` or `not_applicable`.

## Failure Handling

- If imagegen returns a full scene, dense texture, path, prop, text, horizon, or focal object inside a grass tile, discard the raw and regenerate.
- If the shared meadow output still shows repeated square blocks, diagonal mottling, columns, rows, hard value bands, or visibly different zones in the contact sheet or clean preview, mark it `needs_regen`. Passing file and connector validation is not enough.
- If the clean preview does not look like a calm stage where chibi avatars and object-layer foliage can sit naturally, set `sceneFitCheck` to `fail` even if the tile is technically seamless.
- If the mobile or desktop clean preview shows visible square tile boundaries, pasted candidate blocks, or a path/destination patch that does not blend into the surrounding grass, set `cleanPreviewCheck` to `fail`. Do not mark it `pass` just because connector, edge-profile, or family-cohesion validation passed.
- If the grass variants do not share lighting, brushwork, and value range, set `familyCohesionCheck` to `fail`.
- If produce fails, rerun only the affected asset with the printed producer command.
- If `tight-center` produces blocky family transitions, try at most the two documented alternate crop plans from the same raw source, refresh `grass-family-sheet`, and commit only the best candidate set.
- If validation fails because a contract changed, stop and report. Do not edit validators or manifests during a generation run.
- If any validator or proof command fails and the run later recovers, the final handoff must explicitly name the first failed command, the failure summary, the recovery action, and the final passing command/log. Do not collapse a recovered failure into a simple all-pass summary.
- If `--check-edge-profiles` fails, inspect the adjacency sheet before retrying. The heuristic is allowed to be conservative, but visible path-band, grass-edge, or edge-stack seams must be regenerated rather than papered over with metadata.
- If `--check-family-cohesion` fails, treat it as a warning that the tiles may be separate-looking paintings even when edge profiles pass. Inspect the contact, adjacency, and mobile/desktop clean previews; regenerate from one shared source if the family drift is visible.
- If `--check-alpha-halo` reports visible chroma fringe, reprocess with stricter chroma-key cleanup or regenerate the affected raw PNG. Do not leave `alphaCheck: pending` on a candidate whose halo validator fails.
- If `--check-readability` fails, regenerate or reprocess the candidate so the visible alpha bounding box meets the asset's `readability` minimums. Do not compensate by scaling objects with CSS in the preview.
- If a bush candidate looks like many repeated round clumps, broccoli/cauliflower crowns, flower rosettes, or obvious brush stamps instead of one irregular natural shrub mass, set it to `needs_regen` even if alpha, scale, and field screenshots pass.
- If a bush candidate is constructed from many visible leafy segments or mini-crowns, set it to `needs_regen`. The target is a few large overlapping foliage masses, not a collection of many small shrub pieces.
- If a light foliage candidate reads bright yellow/lemon and pulls attention from the chibi/path area in the mobile clean preview, set `sceneFitCheck` and `styleCohesionCheck` to `fail` even if shape/readability pass.
- If an object-layer prop loses its main identity at 48-64px in `mobile-readability-sheet.png` or in the mobile clean field screenshot, set `scaleCheck` or `cleanPreviewCheck` to `fail`. Passing the 256px contact sheet is not enough.
- If a field prop only looks good as a large 256px contact-sheet illustration, set `scaleCheck` to `fail`. In the current DOM preview, small scene props render at roughly 52x52 CSS pixels on the 375x667 mobile viewport and roughly 90x90 CSS pixels on desktop, with the visible alpha shape often only 30-48px wide on mobile. Dense gills, many spots, tiny caps, root tangles, bark chips, fine veins, and glossy hero-object rendering are review failures for these props.
- If a chibi reference, grouped state sheet, or composed candidate looks like it uses more than roughly `20` visible design colors, or solves softness with many near-duplicate beige, cream, blush, glow, or gold tones, regenerate from the palette plan. Do not try to make a bloated chibi compliant by post-split quantization or palette crushing; that is a diagnostic experiment only and not a production candidate.
- If a chibi reference or state sheet fixes palette bloat by becoming hard pixel art, clean vector/cel icon art, a large anime/fashion turnaround, quadrant-filling character art, or a generic flat doll with earrings/jewelry, mark `styleCohesionCheck` and `stageContractCheck` fail. Palette reduction must preserve the selected concept’s field readability.
- If a Thalla chibi reference or state sheet turns authority/status into royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, gold filigree, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, or repeated gold badges, mark `styleCohesionCheck` and `stageContractCheck` fail. Status must read from silhouette/posture/robe blocks and `1-2` flat mycelium marks.
- Intentional vegetable or strange-flower references are allowed only for assets with `role: "funny_foliage_prop"` such as `mutant_broccoli_bush_01`; do not use that allowance to approve accidental broccoli shapes in natural `bush_cluster_*` assets.
- If visual review fails, set the active rows to `needs_regen` or `rejected`, leave app-facing PNGs untouched, commit the review manifest if it changed, and stop.
- If visual review passes as `needs_review`, stop and ask for human approval before promoting candidate PNGs to app-facing paths.
- If visual review is waiting for human approval but has any remaining visual caveat, prefer `needs_review` with the affected check left `pending` or `fail`; reserve all-pass rows for candidates the Visual Critic would be comfortable promoting after explicit human approval.
- Every candidate run must update `docs/home-field-asset-review.json` with a per-asset visual verdict for the generated IDs. Do this even when the verdict remains `needs_regen`; fresh evidence with stale reasons/checks is a failed handoff.

## Handoff Report

Every generation run ends with:

```text
Grass tile candidate batch complete.
Candidate folder: [open in Finder](/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/candidates/grass-family/latest)
Committed assets: <none unless human approval promoted the candidate>
Review evidence:
  Candidate folder: [open in Finder](/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/candidates/grass-family/latest)
  Contact sheet: .agent/home-field-workspace/review/contact-sheet.png
  Grass family sheet: .agent/home-field-workspace/review/grass-family-sheet.png
  Adjacency sheet: .agent/home-field-workspace/review/adjacency-sheet.png
  Mobile readability sheet: [mobile readability sheet](/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/review/mobile-readability-sheet.png)
  Candidate field mobile: [mobile field screenshot](/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/review/home-field-candidate-mobile-clean.png)
  Candidate field desktop: [desktop field screenshot](/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/home-field-workspace/review/home-field-candidate-desktop-clean.png)
  Clean preview screenshots: <only after human-approved promotion>
Review verdicts:
  <asset_id>: <needs_review|needs_regen|rejected> — <short visual reason + check summary>
  <asset_id>: <needs_review|needs_regen|rejected> — <short visual reason + check summary>
  <asset_id>: <needs_review|needs_regen|rejected> — <short visual reason + check summary>
Notes:
  <retry/rejection/remaining issue summary>
  Recovered validation failures: <none | failed command -> recovery action -> final passing command/log>
```

For chibi runs, the handoff must also name `npm run game:home-field:next -- --preset=chibi-proof` in the command list. If the run stops at the reference gate, explicitly say that split-frame verification, candidate production, candidate evidence, candidate preview, and `record-chibi-verdict` were not run because no candidate manifest exists yet.

Do not wrap the candidate folder or candidate field screenshot paths in backticks in the final response. They must be Markdown links so the reviewer can open them from Codex Desktop.

### Thalla · directional recovery after a rejected sheet

Follow [direction panels](home-field-chibi-candidate-contract.md#direction-panels). The artist uses each of the four queue prompts separately. The coordinator keeps all original attempts, including failed variants, with their requests. Feed only the four selected paths into a diagnostic pack. The independent reviewer checks body proportions before motion, compares each carrying hand, both leading feet and the loop, and reads actual alpha. Inspect the pilot's central 48 px crop as well as the full frame. An unchanged path or successful pack never grants approval. Reject a gap or failed view without replacing the other three. Run the [blind motion review](home-field-chibi-candidate-contract.md#blind-motion-review) at phone size before sharing the artist verdict or retrying a panel.

The source manifest is JSON keyed by `down`, `up`, `left`, `right`. Each entry contains `file` relative to the manifest and the expected original `sha256`. Run `node app/scripts/workflows/pack-thalla-panels.js <manifest.json> <unique-review-name>`. Results go to `.agent/home-field-workspace/directions/<unique-review-name>/`. The report records source and output hashes, slot mapping, geometry and issues. Nonzero exit means stop. If a review PNG was emitted it may be inspected to diagnose the failure only. Never feed an unsuccessful output into production preflight. Even a clean result needs independent visual and palette review and the full standard pipeline.

For a Thalla handoff after independent review, record the SHA-256 of the visually reviewed grid as `reviewedSha256` in the input manifest. Where the only packing fault was residual alpha in unused margins, inspect the raw coverage and record the repair decision first. Rebuild from the **original panels** using `node app/scripts/workflows/pack-thalla-panels.js <manifest.json> <unique-handoff-name> --handoff`. Do not rename or stage a diagnostic PNG. The handoff rejects a changed grid, source padding above 3/255, or output padding above 1/255. It clears only the pilot's unused margins and top/bottom border, recording source counts and changed pixel indices in `supplied/<unique-handoff-name>/source.json` under the same workspace. Verify the untouched pixels and source hashes independently. Run normal preflight on the new `source.png`, then archive, stage and verify. A passing run provides a candidate for review. Approval still belongs to the owner.

### Release verification

Run `npm run game:home-field:validate -- --production` for the currently enabled assets and `npm run game:home-field:validate -- --release` for the complete field roster. Verify the 36 ordered arena pairs with `PLAYWRIGHT_SPEC=home-field-roster.spec.js npm run game:test:e2e`. Check the ordinary build with the server flag disabled, enabled and forced off. Preserve the active run across restarts. A local candidate preview is separate from the release build. Follow the [release sequence](arena-plan.md#release--действующая-очередь).
