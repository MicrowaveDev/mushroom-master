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

Stage 3 includes `morra` under the [current design brief](characters/morra.md). Parallel [ART-SIX](arena-plan.md#art-six) studies do not grant production approval.

## Quality experiments

For a separate candidate-only comparison follow the transparent source and outline checks in [ART-Q](home-field-imagegen-requirements.md#transparent-candidates--art-q). Inspect the 8×4 grid before reduction and compare full-colour 128px cells against the released scale. For Thalla use the portrait, selected B and original stride sheet 3 in that order for the ART-Q derivative. This exception is limited to the visual experiment. Preserve the reference order and source gates of the production proof. A quality experiment does not authorize promotion.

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

The [release roster](arena-plan.md#release-roster) records the owner’s one-time allowance for current idle and minor motif variations. Use the exact client SHA-256 values in [the review registry](home-field-asset-review.json). New art and skins require a new review. This acceptance covers client integration only.

Stage 1 proves identity and mobile readability before full animation polish. It still uses all 32 runtime slots, but it does not require all 32 frames to be unique; simple holds/in-betweens are acceptable when the grouped sheet preserves consistency.

Use a grouped-state visual workflow:

Follow docs/home-field-chibi-style-reference.md and style.chibiFit for all six field heroes. Use built-in image_gen locally without asking again. Open both with view_image, log both SHA-256 hashes and attach via referenced_image_paths in order. Game portrait first, then selected B.png with handheld lantern for Thalla or neutral A.png for everyone else. C.png guides expression only. Stop if either input is missing. No paid API or public writes. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B. After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames.

Run `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof` first. Use its SourceGate recovery production attempt when the recorded `localSourceMode.sourcePath` is blocked. Keep the original under `.agent/home-field-workspace/supplied/` and verify its SHA-256 against the saved bytes and exclusions. Pass the same fresh `--source` to preflight, archive and stage in order. Stop on failure. Verify and palette-audit the derived reference proxy and grouped sheet before split, then follow all candidate, evidence, preview, visual and verdict gates. Human approval remains separate.

The archive step is mandatory for regeneration runs after a rejection only after preflight passes. Previous rejected state sheets, raw frames, reference sheets, and candidate outputs are negative examples only. Do not let `test -f` or producer success on existing files count as generation work. Use the archive helper instead of broad `rg`, `find`, or custom shell moves; it reruns preflight with the current environment and prints the moved-file manifest.

The sprite-box reference sheet is allowed only as visual guidance. Save it under:

```text
.agent/home-field-workspace/reference/thalla_chibi_turnaround.reference.png
```

The reference sheet should show the same Thalla design in the four facing directions `down`, `up`, `left`, and `right`, with the same proportions, camera angle, palette, and detail budget. It must behave like a compact sprite extraction guide: four tiny source-sprite views inside invisible `96x96` boxes with most of the sheet left transparent, not a conventional large character-turnaround sheet. Prefer a compact source canvas around `512x384` or smaller; do not accept a `1536x1024` showcase canvas with enlarged figures just because the empty magenta ratio is high. Each major visible character blob should fit within the verifier's `128x128px` tolerance for the `96x96` source-sprite contract. It may include labels outside the art if useful for human review, but it is not a production raw source, not a runtime spritesheet, and must not be sliced into final frames.

Stage derives a technical proxy from the grouped sheet. Never attach the proxy or historical sheets.

Stage the complete grouped sheet under the following path.

```text
.agent/home-field-workspace/raw/thalla_chibi.states.source.png
```

This grouped state sheet is the required source for all final state tiles so face, hair, outfit, outline, palette, detail level, pose, and motion stay consistent across idle and walk frames. Row order is `down`, `up`, `left`, `right`; columns `0-1` are idle; columns `2-7` are the walk lane. Idle column `0` is the normal planted pose, and idle column `1` is only a little `1-3px` bob/squish: the cap/head top may dip a few pixels and the body may compress slightly, but the character must remain standing with nearly the same alpha height. This bob/squish must exist in the grouped state sheet itself. Do not synthesize idle motion after splitting by shifting, squashing, stretching, repainting, or otherwise changing frame pose/silhouette. Do not bend the knees into a crouch, make the body sit low, or shorten the visible silhouette dramatically. Every cell must remain character-only: no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked shadows, floor/background pieces, or other non-character components outside the main sprite body. The source may be exactly `512x256` or a larger proportional `8x4` sheet for cleaner downscaling, but a large polished anime/turnaround sheet that ignored the requested source scale is not style-approved by normalization alone. Use transparent_background: true for every new character sheet and retry. Require genuine RGBA transparency in margins and gaps, no matte or chroma backdrop. Do not generate final idle/walk states as 32 separate imagegen calls; that was the main style-drift failure in the 2026-06-22 rerun. Single-cell image regeneration is allowed only as a targeted, human-approved repair after a grouped sheet mostly passes but one cell is defective; deterministic post-split edits may clean alpha, remove chroma-key fringe, crop, or resize only, not alter pose, motion, silhouette, style, or identity.

**Proportional inputs.** Preserve the raw PNG and its original SHA-256. For an exact 2:1 source at least 512×256, the square cell pitch is width/8 = height/4. An integer pitch uses the existing per-cell checks. For a fractional pitch, every source pixel contributing to the outermost row or column of any delivered cell must have alpha zero before filtering. The tooling checks those strips, scales the entire image once in memory with premultiplied alpha to 512×256 and verifies all 32 cells again. Proxy creation and splitting use the same normalized grid. Never crop, individually rescale poses, round cell origins independently or clean a rejected hash to make preflight pass. Any blocked hash still fails even if the geometry is valid.

Quality bar: the composed chibi must look at least as crisp, contrasted, and finished as the approved Home Field props at scene scale. Avoid blurry/downscaled sticker results. Require a chunky readable silhouette, thicker warm dark outline, clear face/hair/outfit value separation, and finished hand-drawn polish comparable to the bushes, mushrooms, and gates in the clean preview.

### Limited Sprite Palette

Developer feedback on the 2026-06-26 candidate: "Palette is too large. It needs fewer than 20 colors." Treat this as a production art-direction gate.

For Stage 1 chibis, generate with a deliberately small sprite palette:

- target `12-18` artist-visible colors across the whole character sheet, and stay under `20`;
- exclude transparency from that count;
- do not count unavoidable single-pixel edge interpolation from resize/alpha cleanup as new design colors, but visible clusters, gradients, airbrush shading, soft glow, or many near-duplicate beige/gold tones do count as palette bloat;
- use shared ramps: one warm dark outline/shadow, one shared deep umber/plum, one or two bone highlights, `2-3` hair and shoulder-fan tones, `2-3` outfit/body tones, `2` gold identity tones, and `2-3` face/skin tones;
- reuse colors between hair, outfit, skin, and gold marks whenever possible instead of introducing new local shades for tiny details;
- use broad flat clusters and one-step shadows/highlights, not painterly gradients, soft blush fields, many cap spots, scattered gold freckles, or separate tones for each facial/robe detail.
- represent Thalla's authority through the shoulder fans, outfit blocks, posture, and `1-2` flat mycelium/spore marks only; do not spend palette or detail on royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, gold filigree, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, or repeated gold badges.

This is not permission to switch to hard pixel art, clean vector/cel icon art, or a generic flat anime turnaround. The desired result is still a hand-drawn 2.5D field sprite with smooth-enough silhouettes after `--resize`, but its source art must be designed like an indexed small-palette sprite. Do not use "exactly 16 swatches", "hard-edged cel shading", or similar prompt overcorrections if they destroy the soft childlike expression. If the composed preview looks like it uses a soft illustration palette with more than roughly `20` visible colors, mark it `needs_regen` even when mechanical validators pass.

After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames. Reject repairs that flatten the sprite into a hard toy, flat icon or generic mascot even if palette audits pass.

Deterministic/mechanical fallback drawings are allowed only as explicitly requested diagnostics. They must not be committed or reported as a fresh imagegen art candidate, even if they pass dimensions, alpha, frame-count, and manifest checks.

Record UTC start before rendering. Use referenced_image_paths with both inspected inputs in order. Omit num_last_images_to_include. Save returned PNG bytes to a unique .agent/home-field-workspace/supplied/<run>.png without overwriting, or claim the single identified fresh output with npm run game:home-field:claim-imagegen-output -- --since=<start-iso> --dest=.agent/home-field-workspace/supplied/<run>.png. Verify PNG decoding, dimensions and all 32 cells, compare SHA-256 of original and saved bytes (shasum -a 256), record prompt, time, path and hash. Stop on missing, ambiguous, mismatched or rejected output. A chat render alone is insufficient.

Use the queue verifier on staged outputs before processing.

After generating the grouped state sheet, run:

```bash
npm run game:home-field:verify-chibi-proof-files -- --state-sheet
npm run game:home-field:split-chibi-state-sheet -- --resize
```

Use smooth resizing (`--resize`) when composing higher-resolution isolated source frames into the `64x64` runtime sheet. Do not use nearest-neighbor resizing for production candidates; hard pixel stair-steps are a rejection signal for this hand-drawn field-sprite style.

For legacy keyed sources only, if alpha/halo validation fails because chroma-key tolerance needs recovery, run `npm run game:home-field:recover-chibi-alpha -- thalla`. The helper iterates bounded safe tolerances, reruns split/produce/file verification, and stops only when alpha/halo validation passes. Do not hand-try tolerance values, and do not use alpha recovery to mask style, pose, identity, baked-shadow, or animation failures.

Ignore the legacy single manifest `sourcePath` (`.agent/home-field-workspace/raw/thalla_chibi.source.png`) for Stage 1 production. It may exist for older prompt printers, but it is not a valid input for the compact frame contract. Stage 1 producers must use the split raw frame files below.

The minimum accepted Stage 1 producer input is 32 isolated character-only frames derived from the grouped state sheet:

- `2` idle frames per direction: normal planted pose, then a little `1-3px` bob/squish pose
- `6` walk-lane frames per direction

The idle loop and walk lane may be simple, but neither may be static. Idle should be a two-frame `normal -> little bob/squish -> normal` loop, with only `1-3px` of vertical motion/compression so it stays readable at `64px`. The validator rejects deep idle squats when frame `1` loses too much visible height, shifts its alpha center too far, or drops the head/body too low. The validator passing is not permission to manufacture the bob after split; if the grouped state sheet lacks the bob, regenerate that grouped sheet. Aim for a simple `4`-pose walk cycle distributed across the `6` walk-lane slots; the extra two slots may be subtle holds, settles, or in-betweens, not six important poses. At least `3` unique walk frames per direction must survive into the composed candidate sheet. Keep B’s lantern attached to the same hand throughout. The carrying arm may move less. Verify free-arm counter-swing, alternating leg contacts and weight transfer, stable planted feet without sliding and seamless loops in all four directions. Lantern sway alone never counts as a step.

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

Review 64x64 frames at 80 CSS px visible height on mobile (also 76 and 92) and in the desktop field:

- follow [`docs/home-field-chibi-style-reference.md`](home-field-chibi-style-reference.md) for the target field-sprite proportions: slim body with visible waist, readable arms and both legs, head about half the height, warm dark irregular outline, simple costume blocks, planted feet/base over the shared chibi shadow layer, and elevated 2.5D map read;
- Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B.
- simple face planes, expressive golden eyes, mitten hands and grounded feet
- preserve the shoulder mushrooms in every direction
- visible elf ears whenever ears are visible
- strong silhouette readable without labels
- simple readable costume, not portrait-level detail
- elevated top-down 2.5D map-sprite camera, with the top of the head visible
- compact standing pose seen from above like a small hub character, not a front-facing portrait sticker
- clear feet/base grounding
- no baked ground shadow in any chibi frame; use the separate shared `chibi_shadow` renderer/asset layer under the character
- no detached motion/action lines, squiggle marks, speed lines, punctuation-like accents, text marks, stray specks, baked floor/background bits, or other non-character components outside the main sprite body; chibi-quality validation rejects detached mark clusters
- warm dark outline and quiet Home Field palette fit
- no old monk, elderly gnome, beige mascot pawn, faceless mushroom token, skull-mask face, hollow pin-dot eyes, blank mask face, or generic robed elder read; mechanical validators do not approve a source that misses the game portrait
- limited source palette: `12-18` visible swatches, fewer than `20` total design colors, with shared ramps instead of many near-duplicate highlights and shadows
- no text, UI, frame borders, floor plane, or baked background
- keep expressive golden eyes visible without glossy highlights, huge white eyes or hollow pin-dots
- no cute-but-generic anime/chibi character sheet; large glossy/white eye shines, missing short white hair, or brooch/medallion/clasp-like chest ornament are `needs_regen` even if the sheet is cute and mechanically clean
- no realistic doll-photo rendering, glossy plastic toy rendering, fashion-doll proportions, or porcelain figurine material study
- no dense cap spots, scattered gold freckles, robe filigree, many tear/drop marks, or baked blob/cast shadows; if a detail does not read as one of the few large identity marks at `64px`, remove it
- no earrings, fashion jewelry, royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, repeated gold badges, large standalone character-turnaround proportions, soft painterly turnaround figures, quadrant-filling reference art, or over-flat cel/vector/pixel style introduced only to satisfy the palette budget

Follow §11 of `docs/design-requirements.md` for the 64px simplification. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B.

Mechanical checks are necessary but not sufficient. A candidate that passes dimensions, alpha, sheet mapping, or mobile readability still fails if it reads as pixel art, a tiny beige featureless doll, a busy ornate fantasy sprite, a generic elf, a straight portrait sticker, a head cap hiding the white hair, glossy anime-eyed turnaround art, cute generic anime/chibi character-sheet art, quadrant-filling character art, an old mushroom monk, an elderly gnome, a beige mascot pawn, a faceless mushroom token, a tiny uniform mascot/token, a skull-mask face, hollow pin-dot eyes, a blank mask face, or a different renderer from the Home Field reference. Do not upgrade `needs_regen` or failed visual checks to `needs_review` from validator passes, palette audits, or self-authored comparison prose; clear them only after direct portrait visual review.

Stage 1 detail budget:

- `2-3` main body/costume color regions, not layered regalia filigree
- fewer than `20` artist-visible colors across the source sheet; prefer `12-18`
- one bold head silhouette and one simple outfit silhouette
- `1-2` large gold mycelium/spore marks total per frame; no scattered small cap freckles or many gold droplets
- simple expressive features; eyes/mouth must not become portrait focal points, glossy anime eyes, eyelashes, or oversized white-eye stickers
- no jewelry clusters, royal regalia, crown jewels, forehead gems, brooches, chest medallions, pendants, jewelry-like cap crests, scalloped collars, ornamental robe borders, decorative trim clusters, sleeve cuff trim, clasps, collar jewels, repeated gold badges, tiny chains, lace, runic micro-marks or particle halos. Simplify short white hair into broad, visible locks.
- no tall full-body fashion-pose proportions; keep the sprite slim and grounded

## Candidate Workflow

1. Follow the [concept and motion gates](home-field-chibi-style-reference.md). Use the queue to save a fresh grouped Thalla original under supplied, preflight, archive and stage it. Verify and palette-audit both proxy and sheet before splitting.
2. Split that sheet into the 32 raw Thalla frame files under `.agent/home-field-workspace/raw/`.
3. Produce the candidate sheet under `.agent/home-field-workspace/candidates/chibi-active-roster/latest/`.
4. Validate only `thalla`, including `--check-chibi-animation`.
5. Build contact/readability/alpha evidence and mobile+desktop Home Field previews using candidate routing.
6. Reopen the [visual reference](character-motion.html) and follow the [comparison steps](character-motion.md#visual-reference). Independently review motion and portrait likeness before recording the verdict. Update `docs/home-field-asset-review.json` for `thalla` only.

The Stage 1 batch may end with `needs_review`, `needs_regen`, or `rejected`. Human approval is required before promotion to app-facing PNGs or expansion to the next roster stage.

## Direction panels

For Thalla Stage 1 after the three full-sheet rejections, separate drawing from packing. This section supersedes single-call capture of a grouped source. The complete grouped 8×4 source remains mandatory for preflight and all downstream gates. No legacy frame, rejected source, placeholder or mirrored hand may fill a gap.

1. The artist runs the queue and follows the printed recovery. Review the two inputs in order and the matching [field states](character-motion.md#field) in [the viewer](character-motion.html). Use the four exact panel prompts individually with both inspected inputs, genuine transparency and no extra image references. All attached paths, hashes, start time, prompt, output path and SHA belong in the evidence for **each** call. Save unchanged originals under the artist checkout's `.agent/home-field-workspace/supplied/`. Keep a short handoff with the original paths in `.agent/home-field-workspace/directions/`.
2. For a fresh set, first review the right profile. Check the far hand, near empty fist, different leading boots, upright second idle and six intact figures. Where a pose fails, retry only the affected facing with the defect stated explicitly. Keep the successful originals untouched. Record failed attempts too. Avoid repeating a failed prompt. For other views check the carrying hand by anatomy rather than copying the same screen side. Inspect decoded alpha, not RGB hidden under zero alpha. Report any ambiguous hand or gait rather than certifying it. Defer the other views if support or likeness is uncertain.
   Follow the [blind motion review](#blind-motion-review) before another batch. For targeted retries keep the best direction as a local comparison, not another attachment. On the next Thalla pass start with the failing left profile. At 80 CSS px have the reviewer identify which boot leads in source cells 2 and 4 and which heel lifts in 3 and 5, before reading the prompt. Check the near shin crosses the far one, the lantern clears the boot, and the empty fist moves opposite the same-side foot. In both idles the empty hand stays relaxed. If these cannot be read, record the defect and stop the batch before spending attempts on other directions. Distinct silhouette hashes cannot prove a change of support.
3. The coordinator and a different reviewer compare the raw panels, including identity, proportions, lantern, markings, palette and motion. The artist hands back originals without staging. The coordinator packs only reviewed sources. In each 3×2 panel read six cells in row order. Map the two idles and four walk beats to slots [0,1,2,2,3,4,4,5] for an initial hold study. Preserve source SHA per facing, rectangles and slot mapping. Never normalize heights per pose. Check the 1–3 px idle dip and bottom row 61 at alpha ≥127 at 64px. Inspect the 7→2 seam at 150ms. A hold study can fail motion review.
4. Save the assembled sheet separately with its own SHA. It is a derived export, never a raw tool response. Run the existing 8×4 checks unchanged including preflight before archive and stage. Record losses even when a technical check passes. A missing panel or a defect blocks production. Compare the candidate in the field at mobile size and on desktop. Only the owner can approve the exact final artifact.


## Blind motion review

1. **Artist.** Keep the same costume, boot markings, camera and carrying hand. Show a short heel contact, then a flat supporting foot under the hip and a clear gap under the passing boot. Reverse the overlap of the shins and the free-arm swing on the next step. Keep the lantern separated from the knee with a readable outline. A recoloured boot cannot establish a change of support.
2. **Coordinator.** If the same contact defect recurs, pause the batch. Choose one two-pose diagnostic with the same two references, transparency and provenance. To check sole flattening or clearance, compare heel contact with weight transfer. To check a repeated lead leg or identical arm swing, compare [opposite contacts](character-motion.md#opposite-contacts). Trace the empty wrist and the lantern wrist back to their shoulders. Verify thigh overlap independently of the fist. Neither pair proves a complete cycle, replaces a required panel or qualifies for staging. For a retry, carry the observed correction into the requested panel and retain the exact amended prompt.
3. **Independent reviewer.** First receive the review criteria and unlabelled poses at 80 CSS px, without the expected answer or artist verdict. Name the supporting and lifted foot, direction of the free fist and carrying hand. Repeat at 76 and 92 px. Mark uncertain answers. These are preliminary observations only. Before judging motion, receive the same prompt and references as the artist and verify silhouette, age, costume, patterns, attachment and SHA. Record the likeness verdict first, then the motion verdict. A large view cannot overrule unreadable motion at phone size.
4. **In the field.** A failed single panel can go back to the artist on the raw evidence alone. If a sheet is unavailable, compare the same slot sequence on that row in isolation. Keep in-game review pending until all panels are available. Never fill gaps to run the check. Once assembled, inspect the central 48×64 crop, actual zoom and ground motion on 320 and 390 px screens. Verify the lantern stays in the same hand, clear of the boot and distinct from the tunic. Scrub the loop, including 7→2. Compare the source poses with the export. For the diagnostic map [0,1,2,2,3,4,4,5], slots 2–3 and 5–6 are intentional holds. At 150 ms per slot each contact lasts 300 ms. Compare with the four distinct drawings at 150 ms each as an isolated timing study. Record the different cycle lengths (900 and 600 ms). If only the held export slides, correct the packing or timing study before requesting more art. Check [ground displacement](character-motion.md#field) before any runtime change. Neither timing study authorizes a cadence change or an asset promotion.

### Opposite contact review

For Thalla’s left panel use the portrait and B. The [single three-input trial](arena-plan.md#thalla-third) improved the apparent lantern grip but repeated the same leading leg. Keep the diagram in the local viewer. The owner-authorized trial applied only to that diagnostic pair. It does not change the separate six-phase study below.

1. Before sharing the key, ask which thigh crosses in front **just below the hem** in each pose. Follow that contour to its boot. Record each answer and confidence before discussing hands. Do not infer the leg from the counter-swing, colour or boot size.
2. Trace the near shoulder to the hand on the lantern ring in both poses. Check the other fist separately. Look for actual background between the lantern tip and the cuff at game size and on the source. A tangent counts as a failed gap.
3. For comparisons use identical scaling, neutral labels and reverse the order for the second reader. Record disagreement as uncertain. Check the original after revealing the key. A repeated lead leg or unclear grip blocks expansion even if other cues improved. Keep the independent appearance checks and the field gate.

The owner deferred the [separate-contact and single-slot experiments](arena-plan.md#contacts-roster). Continue other heroes’ local studies at the accepted level of detail. Keep the two-input workflow and record any remaining leg ambiguity without repeatedly regenerating for that alone. The field approval and identity checks remain separate.

### Six-phase visual study

For the owner-requested [left walk study](character-motion.md#six-phase-left-profile--study-only) only, use the portrait, B, then a rendered copy of the linked pose diagram, in that order. Record the diagram hash and all three inputs. Keep the visual instructions and identity checks. Replace the idle and four-beat instructions with the six distinct phases. Use native transparency. Store the experiment outside the production queue and review all six drawings at their actual size before any further angles. The diagram is a staging guide for limbs only. Do not copy its colours, guide lines or shapes into the character. The production two-input rule and approval checks remain unchanged.
