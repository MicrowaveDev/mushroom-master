# Character motion and states

Use this map for all heroes and skins. It describes the slots the game consumes. Keep appearance in the [hero profile](../app/shared/character-styles/), [design §§10-E, 11–12](design-requirements.md) and [style reference](home-field-chibi-style-reference.md). Update this map with any change to slot order, facing or state selection.

## Visual reference

[Open the interactive Thalla reference](character-motion.html) locally from the checkout. Open the HTML file directly in a browser. Use **Ссылка на кадр** to share the exact step. Send the repository-relative link so it works across checkouts. Zoom and comparison settings remain local. Try [right-facing idle, frame 24](character-motion.html#selected/3/idle/0), [walking in profile](character-motion.html#selected/3/walk/0), [arena contact](character-motion.html#arena/600/attack/1) or [run outcomes](character-motion.html#recap). For final acceptance also inspect the actual field or battle replay.

1. **Before generation** the coordinator and artist choose the same scene, source, facing, cycle and frame. Pass the link and those choices with the task. For another hero borrow the movement, keeping that hero’s own face, clothing and equipment. Keep the two existing generation attachments. The viewer stays local.
2. **Field** run `npm run game:home-field:validate -- --preview-thalla` before using ART-Q2 C. The local sheet guides proportions and detail. Its walk is still under review. If missing or invalid, [restore the exact source](home-base-forest-edge-art.md) before judging against C. The tracked B3 sheet reproduces only the closed pilot. Neither sheet replaces the selected B drawing.
3. **Independent review** reopen the same view. Compare the candidate at game scale, then step through weight transfer, markings and foot contact at larger scale. Watch a complete loop including the last-to-first transition. Record source path and SHA-256, facing, cycle, slot and screenshots alongside the [three verdicts](#review). Report missing evidence explicitly. For recap compare the corresponding still.

## Handoff

Use the [pose map](arena-plan.md#pose-map) for reviewed default looks. Idle is a gesture reference. Never infer a new skin from a stance or use a concept as a runtime frame. Keep the existing production attachments.


Give the artist and independent reviewer the same section link, hero ID, skin, view, required slots in order, reference paths and SHA-256 hashes. Specify whether the job is a short study or a complete export. Follow the [manual prompt and comparison procedure](home-field-chibi-style-reference.md#manual-pose-prompt) for sprite studies. Keep the existing attachment order. This document is text guidance.

In the actual image request include the section path and spell out only the relevant poses, anchors and layout. The model cannot open repository links. For a study use only the requested subset. For sprite jobs set `transparent_background: true`, inspect raw alpha and keep ground shadows, particles, UI, arrows and text out of the art. Preserve the same face, head size, costume markings, accessory hand and foot baseline.

## Field

[Runtime](../web/src/home-field/mountField.js) · [production contract](home-field-chibi-candidate-contract.md) · [design §11](design-requirements.md)

One transparent 512×256 sheet. Four rows of eight 64×64 cells. Zero-based rows face down, up, left and right respectively. Keep the elevated view even in profile. The 128 px ART-Q2 C comparison sheet is a local reference.

| Slots per row | Draw | Check in motion |
| --- | --- | --- |
| 0, 1 · idle | Planted stance, then a gentle 1–3 px bob | Both feet remain grounded. No crouch or identity change. |
| 2–7 · walk | First foot contacts, weight passes over it, opposite foot contacts, weight passes back. Use two holds or in-betweens as needed. | Both legs take the lead. The free arm counters the step. Keep the carrying hand attached. Check the wrap from 7 to 2. |

For a four-pose side study ask for those four walk beats in order, with the same camera and scale. Shorten the stride if the torso or legs lengthen. Check feet and knees independently of prop sway. A study does not authorize a full sheet.

The player selects the row by facing and switches between idle and walk. Turning, stopping, arrival, camera movement and reduced motion require no extra cells. The reference viewer uses 600 ms per idle frame and 150 ms per walking frame for inspection. In the field, Thalla keeps the 600 ms idle. Her walk advances one slot per six source pixels of travel relative to a 56 px visible figure. Sum each clipped segment in projected ground units, then divide by the sprite scale. Retain the fraction across turns. Camera motion, resize and reduced-motion travel add no phase. A stop returns to idle. At low frame rates a tick may cross several slots. Keep the travelled distance and the original arrival time. Verify every direction on the field before accepting a complete sheet.

### Opposite contacts

[Open the two contacts](character-motion.html#contacts) or [inspect the vector drawing](reference/home-field/thalla-opposite-contacts.svg). Use this comparison for a repeated lead foot or a repeated fist direction in Thalla’s **left-facing** walk. A heel contact and the next passing pose test weight transfer. They do not demonstrate that the other foot takes the next step.

**Artist.** Both figures face screen left. Keep the lantern in the near left hand with a clear gap above the boot. Keep both boot patterns intact. Use the two lines below in a manual study. For the production panel copy the printed left prompt. Keep the portrait and B as the only image inputs.

| Contact | Source panel, zero-based | Held export, left row | Pose instruction |
| --- | --- | --- | --- |
| A | 2, top right | 18–19 | Far right heel leads. Near left toe trails. Empty right fist projects behind the torso on screen right. |
| B | 4, bottom middle | 21–22 | Near left heel leads. Far right toe trails. Empty right fist projects in front of the torso on screen left. Reverse shin overlap. |

The export numbers apply to the diagnostic mapping `[0,1,2,2,3,4,4,5]`. The isolated pair has no idle or passing poses. Never pack it or use it as evidence of stride timing.

**Coordinator.** Give an independent reviewer only the unlabelled candidate pair at equal scale, first at 80 CSS px, then 76 and 92. Include 68 for the compact field. Do not send this page, the expected answer, artist notes or the prompt before the initial reading. Ask which leg leads by depth, which toe trails, where the empty hand sits relative to the body and where the lantern hangs. Record uncertainty. Repeat without colour to check reliance on shading and verify overlap in the original.

**Reviewer.** After the blind reading, reopen the diagram and the [comparison packet](#visual-reference). Check the two inputs, hashes, prompt, source, age, proportions, boot leaves and lantern clearance. Record separate [verdicts](#review). Trace each wrist to its shoulder. If the arm changes but the same thigh stays in front, the lantern switches hands, or the legs can only be guessed from colour, hold the batch under the [blind review rules](home-field-chibi-candidate-contract.md#blind-motion-review).

**What the trial showed.** Two blind readers identified the leading leg with moderate confidence at 80 px and low confidence at 68 px. The labelled overlay is for explanation after the reading. The generated pair reversed the fist but repeated the leading thigh and lost the near-side grip in A. Check both even when the arm cue looks right. See the [first experiment](arena-plan.md#thalla-contacts). In the [three-input repeat](arena-plan.md#thalla-third) the near hand held the lantern in both poses, but the near thigh still led twice. Use the [legs-first review](home-field-chibi-candidate-contract.md#opposite-contact-review).

### Six-phase left profile · study only

[Open the visual guide](reference/home-field/thalla-six-left.svg). Read each row left to right. The dark limb is the far right one, the orange limb the near left one. The colours identify depth in this diagram only. Keep the hero's own costume and patterns.

| Drawing | Support and action | Check at 80 CSS px |
| --- | --- | --- |
| 1 | Far heel touches, toes raised | Near heel is up behind the hip |
| 2 | Far sole flattens under a flexed knee | Near toes leave the ground |
| 3 | Far shin supports the body | Near knee passes in front of the supporting leg |
| 4 | Near heel touches | Near shin leads, empty far fist forward |
| 5 | Near sole takes weight | Far heel rises and rear knee bends |
| 6 | Near shin supports the body | Far foot passes behind it and swings into 1 |

Use one 3×2 walk-only study. Keep the left hand attached to the lantern at the hip. The diagnostic row maps the six drawings directly to slots 2–7. It supplies no idle frames. Never send it to the idle-plus-four packer. Inspect 6→1 at the actual zoom and compare sole displacement against the ground. A six-image hash check cannot establish a believable stride.

### Right-facing stride study · local only

Compare planted-foot positions in screen pixels under actual camera zoom, including the wrap from slot 7 to 2. In the original fixed-time study at 240 world units/s, six equal frames move the ground 216 units over 900 ms. The two experimental strips cover 144 units. Each inserted passing pose splits one 150 ms interval. Use [75, 75, 150] twice for Thalla `bc4edf8e` and [150, 75, 75] twice for Lomie `3d3fd14d`, in milliseconds. These timings apply only to the named studies. Keep the approved sheet cadence. Check silhouette at 76/80/92 CSS px and clipping at both field edges with responsive zoom, including 320×568.

At desktop zoom the 600 ms study still slides. Compare a phase driven by screen distance against the fixed interval before producing other views. At 1440×900, the measured cycle length in CSS px was 67.5 × visible height / 116 for Thalla and 73 × visible height / 116 for Lomie. The shortest poses can disappear at 30 Hz. Record skipped poses, total travel time and stance on arrival. Do not slow the player or silently change the live timing contract to make a study pass.

## Arena

[Sheet registry](../web/src/home-field/duel/sheets.js) · [state selection](../web/src/home-field/ArenaScene.js) · [animation](../web/src/home-field/arena.css)

One transparent 1280×256 lossless WebP strip per supported view. Five 256×256 cells with feet aligned to the bottom edge y=248. The last occupied row at alpha ≥127 is 247 (zero-based). Reserve the final eight rows below the soles, matching both pilot strips. Face the opponent. The pilot registers [Thalla on the left](../web/src/home-field/duel/thalla.webp) and [Lomie on the right](../web/src/home-field/duel/lomie.webp), default skins. Verify the actual side before reuse. Preserve asymmetric markings and grips.

| Slot | Draw in this order |
| --- | --- |
| 0 · idle | Balanced ready stance, feet planted. |
| 1 · wind | Shift weight back, prepare the striking arm or weapon. |
| 2 · contact | Extend toward the opponent, keep the same body proportions. The client moves the actor across the stage. |
| 3 · guard | Brace and cover the body, without a wounded expression. |
| 4 · recoil | React away from the hit with visible weight transfer. |

| Game state | Existing poses and presentation |
| --- | --- |
| Ready, waiting | Idle. |
| Attack | Wind, contact, wind, idle. Reuse the return poses. |
| Full block | Guard, then idle. No recoil. |
| Partial block with damage | Guard, recoil, idle. |
| Damage without block | Recoil, idle. |
| Stun, skipped turn | Status belongs to the affected fighter. A skipped turn has no attack. |
| Item activation, retaliation, status effects | The client places effects, icons and damage on the appropriate fighter. No extra sprite. |
| Pause, seek, reduced motion, high speed | Reuse the event poses. Check the full attack at 2×, shorter movement at 4× and static outcome at 8× with normal playback settings. |
| Win, loss, draw | Use the separate [arena finals](#arena-finals) strip after the confirmed result. Keep the five combat slots unchanged. |

Review both attack directions and the return to idle in the actual replay. A fighter changing sides as an attacker does not require swapping sheet slots.

For the local Kirt bow study, check the hand, string and arrow during recovery. Returning through a loaded wind-up frame after release makes an arrow reappear. Test a direct return to idle for this strip before registry approval. Retain the common return for other heroes.

## Run recap

Follow the [recap workflow](run-recap-chibi.md) for two standalone illustrations per hero, `cleared` and `eliminated`. Use its pose, composition and reference rules. These images never occupy field or battle slots.

## Arena finals

[Compare the three outcomes on both sides for each character](character-motion.html#arena-finals).

Default skin, two independently drawn views. Stage left faces right, stage right faces left. Use the same-view idle (slot 0) in the [arena registry](../web/src/home-field/duel/sheets.js) and [viewer](character-motion.html#arena/600/attack/3) for the starting silhouette. Keep all asymmetries, grip and costume. No horizontal flips. Use [the same checks](home-field-chibi-style-reference.md#silhouette-review) as for combat. Corven uses the approved [graphic variant В](reference/home-field/corven/graphic.png). The viewer loads both finals from the client registry paths. Earlier studies illustrate gestures only.

Each separate transparent 768×256 lossless WebP strip contains three 256 px cells. Align ground contact to y=248 exclusive at alpha ≥127. Keep the same head scale through all three, including kneeling. No platforms, shadows, text, VFX or HUD. No reuse of run recap art.
- 0 win — confident joyful, lift the signature object or free arm, grounded stance. Keep equipment attached.
- 1 loss — exhausted, bowed head, one knee down, equipment lowered. Stable support, no mid-hit freeze.
- 2 draw — two planted feet, loosened shoulders, lowered hands, catching breath, composed neutral face. Distinct from guard, defeat and idle.

## Review

Return the exact prompt, ordered sources, raw output, exported slots where applicable and a comparison at game size. Record separate verdicts for silhouette and apparent age, markings and equipment, and movement or still pose. For studies identify untested directions. A missing required pose, repeated support leg, sliding foot or visible identity drift blocks expansion. Follow the [silhouette review](home-field-chibi-style-reference.md#silhouette-review) before approving another batch.
