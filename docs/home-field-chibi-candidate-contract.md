# Home Field Chibi Candidate Contract

Date: 2026-05-26

This contract is the stop-gate for active-roster Home Field chibi candidate generation. It keeps the first production pass small enough to review honestly before expanding to the whole roster.

For shared imagegen requirements, read [`docs/home-field-imagegen-requirements.md`](home-field-imagegen-requirements.md). For the causal history behind these rules, read [`docs/home-field-chibi-regression-ledger.md`](home-field-chibi-regression-ledger.md). Do not remove or weaken a rule until you understand which regression it was added to prevent.

## Staged Scope

Stage 1 is a one-character proof:

- Generate `thalla` only.
- Candidate-only output. Do not overwrite app-facing PNGs.
- Do not approve candidates and do not set `accepted: true`.

Stage 2 may generate `lomie`, `axilin`, `kirt`, and `dalamar` only after Stage 1 passes mobile readability, identity, alpha, and Home Field preview review.

Stage 3 may add `morga` after her character-design contract is explicit enough for production chibi work. Until then, Morga is not part of the first proof batch.

## Sheet Shape

Each character still uses the locked Home Field runtime sheet shape:

- Output canvas: `512x256`
- Frame size: `64x64`
- Grid: `8` columns x `4` rows
- Row order: `down`, `up`, `left`, `right`
- Columns per row: `0-1` idle frames, `2-7` walk frames
- Idle action: column `0` is the normal planted pose; column `1` is a little `1-3px` bob/squish that can loop back to normal, not a crouch, seated pose, or deep squat
- Transparent background
- Character feet/base grounded near the bottom of each frame
- No baked ground shadow in frames; the renderer supplies the shared separate `chibi_shadow` layer under the feet/base

## Stage 1 Frame Contract

Stage 1 proves identity and mobile readability before full animation polish. It still uses all 32 runtime slots, but it does not require all 32 frames to be unique; simple holds/in-betweens are acceptable when the grouped sheet preserves consistency.

Use a grouped-state visual workflow:

Standing authorization covers built-in image_gen for fresh local Home Field candidates without asking again. For Thalla, generate a new complete 8x4 sheet text-only or use a fresh authored PNG. Never attach styleReferences (comparison only), use paid APIs, promote automatically or write public files.

Run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` first. Use its SourceGate recovery production attempt when the recorded `localSourceMode.sourcePath` is blocked. Keep the original under `.agent/home-field-workspace/supplied/` and verify its SHA-256 against the saved bytes and exclusions. Pass the same fresh `--source` to preflight, archive and stage in order. Stop on failure. Verify and palette-audit the derived reference proxy and grouped sheet before split, then follow all candidate, evidence, preview, visual and verdict gates. Human approval remains separate.

The archive step is mandatory for regeneration runs after a rejection only after preflight passes. Previous rejected state sheets, raw frames, reference sheets, and candidate outputs are negative examples only. Do not let `test -f` or producer success on existing files count as generation work. Use the archive helper instead of broad `rg`, `find`, or custom shell moves; it reruns preflight with the current environment and prints the moved-file manifest.

The sprite-box reference sheet is allowed only as visual guidance. Save it under:

```text
.agent/home-field-workspace/reference/thalla_chibi_turnaround.reference.png
```

The reference sheet should show the same Thalla design in the four facing directions `down`, `up`, `left`, and `right`, with the same proportions, camera angle, palette, and detail budget. It must behave like a compact sprite extraction guide: four tiny source-sprite views inside invisible `96x96` boxes with most of the sheet left as empty `#ff00ff`, not a conventional large character-turnaround sheet. Prefer a compact source canvas around `512x384` or smaller; do not accept a `1536x1024` showcase canvas with enlarged figures just because the empty magenta ratio is high. Each major visible character blob should fit within the verifier's `128x128px` tolerance for the `96x96` source-sprite contract. It may include labels outside the art if useful for human review, but it is not a production raw source, not a runtime spritesheet, and must not be sliced into final frames.

Stage derives the reference from the grouped sheet. Compare visually against these references only.

- `docs/reference/home-field/chibi-thalla-previous-best-2026-06-26-state-sheet.png`: primary positive compact grouped-sheet proportions and charm; fix palette bloat/ornament.
- `docs/reference/home-field/chibi-thalla-liked-2026-06-23.png`: primary positive youthful little-girl face/cap/robe appeal, cute dark storybook warmth, simple BJD-inspired chibi doll face, smooth BJD-like face planes, compact visible oval/almond doll eyes, rounded cheeks, and soft cute expression; simplify heavily.
- `docs/reference/home-field/chibi-style-agent-log-reference.png`: target scale, outline weight, and scene-scale simplicity only; do not copy symbols/costumes.


Stage the complete grouped sheet under the following path.

```text
.agent/home-field-workspace/raw/thalla_chibi.states.source.png
```

This grouped state sheet is the required source for all final state tiles so face, cap, robe, outline, palette, detail level, pose, and motion stay consistent across idle and walk frames. Row order is `down`, `up`, `left`, `right`; columns `0-1` are idle; columns `2-7` are the walk lane. Idle column `0` is the normal planted pose, and idle column `1` is only a little `1-3px` bob/squish: the cap/head top may dip a few pixels and the body may compress slightly, but the character must remain standing with nearly the same alpha height. This bob/squish must exist in the grouped state sheet itself. Do not synthesize idle motion after splitting by shifting, squashing, stretching, repainting, or otherwise changing frame pose/silhouette. Do not bend the knees into a crouch, make the body sit low, or shorten the visible silhouette dramatically. Every cell must remain character-only: no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked shadows, floor/background pieces, or other non-character components outside the main sprite body. The source may be exactly `512x256` or a larger proportional `8x4` sheet for cleaner downscaling, but a large polished anime/turnaround sheet that ignored the requested source scale is not style-approved by normalization alone. It may use true transparency or flat `#ff00ff` chroma key. Do not generate final idle/walk states as 32 separate imagegen calls; that was the main style-drift failure in the 2026-06-22 rerun. Single-cell image regeneration is allowed only as a targeted, human-approved repair after a grouped sheet mostly passes but one cell is defective; deterministic post-split edits may clean alpha, remove chroma-key fringe, crop, or resize only, not alter pose, motion, silhouette, style, or identity.

Quality bar: the composed chibi must look at least as crisp, contrasted, and finished as the approved Home Field props at scene scale. Avoid blurry/downscaled sticker results. Require a chunky readable silhouette, thicker warm dark outline, clear face/cap/robe value separation, and finished hand-drawn polish comparable to the bushes, mushrooms, and gates in the clean preview.

### Limited Sprite Palette

Developer feedback on the 2026-06-26 candidate: "Palette is too large. It needs fewer than 20 colors." Treat this as a production art-direction gate.

For Stage 1 chibis, generate with a deliberately small sprite palette:

- target `12-18` artist-visible colors across the whole character sheet, and stay under `20`;
- exclude transparency and the flat `#ff00ff` chroma-key background from that count;
- do not count unavoidable single-pixel edge interpolation from resize/alpha cleanup as new design colors, but visible clusters, gradients, airbrush shading, soft glow, or many near-duplicate beige/gold tones do count as palette bloat;
- use shared ramps: one warm dark outline/shadow, one shared deep umber/plum, one or two bone highlights, `2-3` cap tones, `2-3` robe/body tones, `2` gold identity tones, and `2-3` face/skin tones;
- reuse colors between cap, robe, skin, and gold marks whenever possible instead of introducing new local shades for tiny details;
- use broad flat clusters and one-step shadows/highlights, not painterly gradients, soft blush fields, many cap spots, scattered gold freckles, or separate tones for each facial/robe detail.
- represent Thalla's authority through the cap silhouette, robe blocks, posture, and `1-2` flat mycelium/spore marks only; do not spend palette or detail on royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, gold filigree, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, or repeated gold badges.

This is not permission to switch to hard pixel art, clean vector/cel icon art, or a generic flat anime turnaround. The desired result is still a hand-drawn 2D field sprite with smooth-enough silhouettes after `--resize`, but its source art must be designed like an indexed small-palette sprite. Do not use "exactly 16 swatches", "hard-edged cel shading", or similar prompt overcorrections if they destroy the warmer BJD-inspired field-sprite charm. If the composed preview looks like it uses a soft illustration palette with more than roughly `20` visible colors, mark it `needs_regen` even when mechanical validators pass.

If palette cleanup, quantization, chroma repair, resize repair, or external palette-aware tools are used, compare the raw generated sheet, repaired source, final candidate, and the two positive Thalla references before recording a verdict. Repair fails if it flattens the old-reference charm into a hard toy, flat icon, generic mascot, or tiny uniform token, or if it erases the soft doll-face warmth, rounded cheeks, compact visible oval/almond eyes, or cute little-girl expression even when palette audits pass. Do not accept a repair because it is merely better than older rejected lineages; the candidate must match the positive references on an absolute basis.

Deterministic/mechanical fallback drawings are allowed only as explicitly requested diagnostics. They must not be committed or reported as a fresh imagegen art candidate, even if they pass dimensions, alpha, frame-count, and manifest checks.

Record UTC start before rendering. Omit referenced_image_paths and num_last_images_to_include. Save returned PNG bytes to a unique .agent/home-field-workspace/supplied/<run>.png without overwriting, or claim the single identified fresh output with npm run game:home-field:claim-imagegen-output -- --since=<start-iso> --dest=.agent/home-field-workspace/supplied/<run>.png. Verify PNG decoding, dimensions and all 32 cells, compare SHA-256 of original and saved bytes (shasum -a 256), record prompt, time, path and hash. Stop on missing, ambiguous, mismatched or rejected output. A chat render alone is insufficient.

Use the queue verifier on staged outputs before processing.

After generating the grouped state sheet, run:

```bash
npm run game:home-field:verify-chibi-proof-files -- --state-sheet
npm run game:home-field:split-chibi-state-sheet -- --chroma-key=#ff00ff --resize
```

Use smooth resizing (`--resize`) when composing higher-resolution isolated source frames into the `64x64` runtime sheet. Do not use nearest-neighbor resizing for production candidates; hard pixel stair-steps are a rejection signal for this hand-drawn field-sprite style.

If alpha/halo validation fails because chroma-key tolerance needs recovery, run `npm run game:home-field:recover-chibi-alpha -- thalla`. The helper iterates bounded safe tolerances, reruns split/produce/file verification, and stops only when alpha/halo validation passes. Do not hand-try tolerance values, and do not use alpha recovery to mask style, pose, identity, baked-shadow, or animation failures.

Ignore the legacy single manifest `sourcePath` (`.agent/home-field-workspace/raw/thalla_chibi.source.png`) for Stage 1 production. It may exist for older prompt printers, but it is not a valid input for the compact frame contract. Stage 1 producers must use the split raw frame files below.

The minimum accepted Stage 1 producer input is 32 isolated character-only frames derived from the grouped state sheet:

- `2` idle frames per direction: normal planted pose, then a little `1-3px` bob/squish pose
- `6` walk-lane frames per direction

The idle loop and walk lane may be simple, but neither may be static. Idle should be a two-frame `normal -> little bob/squish -> normal` loop, with only `1-3px` of vertical motion/compression so it stays readable at `64px`. The validator rejects deep idle squats when frame `1` loses too much visible height, shifts its alpha center too far, or drops the cap/body too low. The validator passing is not permission to manufacture the bob after split; if the grouped state sheet lacks the bob, regenerate that grouped sheet. Aim for a simple `4`-pose walk cycle distributed across the `6` walk-lane slots; the extra two slots may be subtle holds, settles, or in-betweens, not six important poses. At least `3` unique walk frames per direction must survive into the composed candidate sheet.

For retina/source quality, the raw isolated frames may be generated at `128x128` if the run prompt requests it. They must still be simple map sprites and must downscale cleanly to the current `64x64` runtime frames. Larger source pixels are for cleaner alpha and shape control, not for extra detail.

Raw frame names for Stage 1:

```text
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_down_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_down_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_2.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_3.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_4.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_down_5.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_up_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_up_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_2.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_3.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_4.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_up_5.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_left_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_left_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_2.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_3.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_4.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_left_5.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_right_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_idle_right_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_0.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_1.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_2.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_3.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_4.source.png
.agent/home-field-workspace/raw/thalla_chibi.frame_walk_right_5.source.png
```

Run `npm run game:home-field:verify-chibi-proof-files -- --frames` after frame generation and before candidate production.

## Visual Contract

The chibi must read at `64px` on the green Home Field on mobile and desktop:

- follow [`docs/home-field-chibi-style-reference.md`](home-field-chibi-style-reference.md) for the target field-sprite proportions: squat body, oversized but not eye-dominated head, warm dark irregular outline, simple costume blocks, planted feet/base over the shared chibi shadow layer, and elevated 2.5D map read;
- use `docs/reference/home-field/chibi-thalla-previous-best-2026-06-26-state-sheet.png` as a positive direction for compact grouped-sheet proportions and charm, while fixing its palette bloat, ornament, and sticker softness;
- use `docs/reference/home-field/chibi-thalla-liked-2026-06-23.png` as the primary positive direction for Thalla's youthful little-girl chibi face/body read: rounded cheeks, sweet simple expression, compact but visible oval/almond doll eyes, tiny childlike body, and soft hand-drawn field-sprite charm;
- use BJD-inspired chibi doll simplicity: smooth porcelain/resin-like face planes translated into hand-drawn 2D art, rounded cheeks, compact calm face features, visible dark oval/almond doll eyes, mitten-like hands, tiny feet, and a quiet collectible-doll posture;
- mushroom-elf biology first, not a human wearing a mushroom hat and not hair/wig under a mushroom cap
- visible elf ears whenever ears are visible
- strong silhouette readable without labels
- simple readable costume, not portrait-level detail
- elevated top-down 2.5D map-sprite camera, with the top of the mushroom cap/head visible
- compact standing pose seen from above like a small hub character, not a front-facing portrait sticker
- clear feet/base grounding
- no baked ground shadow in any chibi frame; use the separate shared `chibi_shadow` renderer/asset layer under the character
- no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked floor/background bits, or other non-character components outside the main sprite body; chibi-quality validation rejects detached mark clusters
- warm dark outline and quiet Home Field palette fit
- no old monk, elderly gnome, beige mascot pawn, faceless mushroom token, skull-mask face, hollow pin-dot eyes, blank mask face, or generic robed elder read; mechanical validators do not approve a source that misses the youthful little-girl Thalla reference style
- limited source palette: `12-18` visible swatches, fewer than `20` total design colors, with shared ramps instead of many near-duplicate highlights and shadows
- no text, UI, frame borders, floor plane, or baked background
- no glossy anime eyes, eyelashes, or huge white portrait eyes; eyes must be compact but visibly cute dark oval/almond doll features, smaller than the reference screenshot's biggest facial read but not reduced to hollow pin-dots or a skull-mask face
- no cute-but-generic anime/chibi character sheet; large glossy/white eye shines, visible hair/bangs/wig fringe under the mushroom cap, or brooch/medallion/clasp-like chest ornament are `needs_regen` even if the sheet is cute and mechanically clean
- no realistic doll-photo rendering, glossy plastic toy rendering, fashion-doll proportions, or porcelain figurine material study
- no dense cap spots, scattered gold freckles, robe filigree, many tear/drop marks, or baked blob/cast shadows; if a detail does not read as one of the few large identity marks at `64px`, remove it
- no earrings, fashion jewelry, royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, repeated gold badges, large standalone character-turnaround proportions, soft painterly turnaround figures, quadrant-filling reference art, or over-flat cel/vector/pixel style introduced only to satisfy the palette budget

For Thalla, use `docs/design-requirements.md` as the authoritative design source: ancient gold-white mushroom-elf sovereign, black eyes with fiery-gold life, gold tear-like spore traces, luminous gold mycelium across skin, sacred fungal regalia, and a warm bone/gold/white/brown palette. Simplify aggressively for `64px`. Imagegen prompts may translate that canon into "field-sprite leader" / "calm biostasis stillness" language when "sovereign", "regal", or "sacred regalia" repeatedly pulls in jewelry-like ornament.

Mechanical checks are necessary but not sufficient. A candidate that passes dimensions, alpha, sheet mapping, or mobile readability still fails if it reads as pixel art, a tiny beige featureless doll, a busy ornate fantasy sprite, a generic elf, a straight portrait sticker, a human with a mushroom hat or hair under a mushroom cap, glossy anime-eyed turnaround art, cute generic anime/chibi character-sheet art, quadrant-filling character art, an old mushroom monk, an elderly gnome, a beige mascot pawn, a faceless mushroom token, a tiny uniform mascot/token, a skull-mask face, hollow pin-dot eyes, a blank mask face, or a different renderer from the Home Field reference. Do not upgrade `needs_regen` or failed visual checks to `needs_review` from validator passes, palette audits, or self-authored comparison prose; clear them only after direct positive-reference visual review.

Stage 1 detail budget:

- `2-3` main body/costume color regions, not layered regalia filigree
- fewer than `20` artist-visible colors across the source sheet; prefer `12-18`
- `1` bold cap/head silhouette and `1` simple robe/body silhouette
- `1-2` large gold mycelium/spore marks total per frame; no scattered small cap freckles or many gold droplets
- tiny face features only; eyes/mouth must not become portrait focal points, glossy anime eyes, eyelashes, or oversized white-eye stickers
- no jewelry clusters, royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, repeated gold badges, tiny chains, lace, runic micro-marks, particle halos, visible hair bangs, wig fringe, or hairlike strands
- no tall full-body fashion-pose proportions; keep the sprite squat and grounded

## Candidate Workflow

1. Generate only the Stage 1 grouped Thalla state sheet under `.agent/home-field-workspace/raw/thalla_chibi.states.source.png`.
2. Split that sheet into the 32 raw Thalla frame files under `.agent/home-field-workspace/raw/`.
3. Produce the candidate sheet under `.agent/home-field-workspace/candidates/chibi-active-roster/latest/`.
4. Validate only `thalla`, including `--check-chibi-animation`.
5. Build contact/readability/alpha evidence and mobile+desktop Home Field previews using candidate routing.
6. Update `docs/home-field-asset-review.json` for `thalla` only.

The Stage 1 batch may end with `needs_review`, `needs_regen`, or `rejected`. Human approval is required before promotion to app-facing PNGs or expansion to the next roster stage.
