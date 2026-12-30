# Design Requirements

**Type:** Authoritative visual-and-lore design spec.
**Scope:** What the world, characters, and their core visual attributes must communicate. This document defines canon-facing design requirements, not rendering implementation or prompt wording.

**Source of truth inputs:** [`data/channel/generated/mushroom-lore.md`](../data/channel/generated/mushroom-lore.md), [`data/channel/generated/general-lore-context.md`](../data/channel/generated/general-lore-context.md), [`data/channel/characters/*/manifest.json`](../data/channel/characters), and [`data/channel/generated/character-art-pack/analysis.md`](../data/channel/generated/character-art-pack/analysis.md).

For game art, consult [the character profiles](../app/shared/character-styles/) by game ID. Each profile records the game portrait details and the adaptations used for chibi sprites. Keep lore descriptions and field-specific choices separate.

Last verified against source materials: 2026-04-13.

---

## 1. World Identity

- **1-A.** The world is **Mycelium**: a fungal-biological setting where biology has replaced conventional geology.
- **1-B.** The world's central landmark is **YGG-MYCEL / Игг-Мицель**, a colossal black tree that functions as both world-organism and command center.
- **1-C.** The atmosphere must read as **spore-saturated and bioluminescent**, with recurring violet, green, amber, bone, and fungal-neutral tones.
- **1-D.** The setting must feel **organic, symbiotic, and slightly entropic**, not industrial, medieval-generic, or sci-fi-clean.
- **1-E.** Worldbuilding should consistently reinforce the core cycle of **growth, decay, transformation, and reuse**.

- **1-F.** For the opt-in [Roots clearing](meadow-art-direction.md), frame a quiet sunlit center with cool forest depth, giant fungi and foreground roots. Worn grass fades at each threshold. Keep the southern boundary closed and the right bank readable. Check both the empty first visit and the furnished plot. For §15-Y1 use G4-C after the overview. At 390×844 and 1440×900 Thalla is about 62 CSS px tall and the full Arena arch about 268 px. The right edge can crop the arch. Its label must remain readable. Preserve the relative world scale on smaller screens.
  - G4-S uses wooden signs on the inside posts, facing the clearing. Keep the localized Journey status on a second plank. For initial help use outlined warm lettering, two small sparks and a gold pointer above the mushroom. A brief illustrated hand can replace the pointer while idle. Keep the cap unobstructed. Once learned, use small ascending sleep marks. Use the same camera and physical proportions as G4-C.
  - For R5, leave a small botanical trace near the open cap. A single short light ripple and spores may mark contact. Avoid currency cues, repeated bursts and motion under reduced motion. Keep subsequent grass guidance away from the character, cap and HUD.

---

## 2. Shared Mushroom-Elf Character Rules

- **2-A.** The five main heroines are all **mushroom-elves**, not humans with mushroom accessories.
- **2-B.** If ears are visible in an image, they must be **elf ears**.
- **2-C.** Mushroom traits must be integrated into the body, hair, clothing, magic, or silhouette as **biological identity markers**, not added as disconnected props.
- **2-D.** Each heroine must remain readable first as a **distinct individual**, and second as part of one shared fungal civilization.
- **2-E.** Character designs may vary in skin tone, palette, and styling, but they must stay within the world's fungal/organic visual language.
- **2-F.** Eyes, spores, fungal growths, mycelium, decay effects, or symbiotic materials should read as **alive** and world-native rather than cosmetic fantasy decoration.

---

## 3. Shared Visual Language

- **3-A.** The overall design direction is **dark-fairytale fungal fantasy**, not generic high fantasy and not hard sci-fi.
- **3-B.** Every main character must have a **strong silhouette** that is readable without relying on text labels.
- **3-C.** Every main character must have at least one **signature visual motif** tied to her role:
  - Thalla: gold mycelium / biostasis / sacred fungal regalia
  - Lomië: portals / star-spores / lattice mushrooms
  - Kirt: toxic archery / aggressive horned silhouette / neon fungal accents
  - Dalamar: porcelain decay / ash / severe entropy iconography
  - Axylin: fermentation / alchemy / ginger-chaos asymmetry
- **3-D.** Mushroom-world materials should recur across designs: mycelium threads, spores, fungal caps, bone-like growth, bark, resin, rot, glassy organic structures, and living textiles.
- **3-E.** Costumes and props must support the character's function in the circle; they must not feel fashion-random or lore-detached.
- **3-F.** Group presentation should read as one **fungal circle / system** with complementary roles rather than five unrelated designs.

---

## 4. Social and Lore Structure

- **4-A.** The five heroines collectively function as a **single interdependent circle** centered on YGG-MYCEL.
- **4-B.** Each heroine must have a defined domain within the world structure:
  - Thalla: trunk / heart / throne / golden garden
  - Lomië: upper void / pathmaking / crystalline cocoon
  - Kirt: canopy / watchpost / hunting platform
  - Axylin: amber growth / fermentation grotto / alchemy station
  - Dalamar: roots / crypt / ash-processing cathedral
- **4-C.** Their relationships should read as **allied but tension-bearing**, with role contrast and strong personality friction.
- **4-D.** Visual design should support lore function: environment, tools, posture, and ornamentation should reveal what each heroine does in the system.

---

## 5. Thalla Requirements

- **5-A.** Thalla is the **central sovereign / biostasis architect** of the setting.
- **5-B.** She must read as an **ancient fungal force inhabiting or overtaking an elven body**.
- **5-C.** Her palette must prominently include **gold, white, bone, warm brown, and fungal light**.
- **5-D.** Her face and body should retain the canon markers: **black eyes with fiery-gold life in the iris, gold tear-like spore traces, and luminous gold mycelium across skin**.
- **5-E.** Her design must communicate **regal authority, sacred danger, and organic assimilation**, not brute violence or chaotic mess.
- **5-F.** Her associated spaces and props must support her role as ruler, cultivator, and assimilator: **Golden Reliquary, living garden, spore-laden regalia, symbiotic armor, relics, and trophied remains**.

---

## 6. Lomië Requirements

- **6-A.** Lomië is the **guide / architect of paths and dimensional routes**.
- **6-B.** Her design must communicate **distance, precision, and spectral elegance** rather than raw force.
- **6-C.** Her palette must center on **deep green, indigo, violet, silver, white spores, and cold portal light**.
- **6-D.** Her silhouette and effects must support **space-cutting and portal magic**, especially through flowing layers, drifting spores, lattice mushroom forms, and void-like accents.
- **6-E.** Her signature artifact is the **Triple Knot of the Abyss** staff with lattice-mushroom forms containing void energy.
- **6-F.** Her environment must read as elevated, crystalline, and threshold-like: **glass cocoon, black reflective floor, portal points, floating spores**.
- **6-G.** Give the oval openings on the green cap a milky white interior and a faint glow suggesting the release of spores. This detail supersedes the dark slots on the existing portrait. Preserve the violet underside and smaller round white spots. Keep drifting particles separate from the sprite.
- **6-H.** For Lomië’s default chibi, use the [left-facing idle cap](reference/home-field/lomie-cap.png) as the pattern reference. In this view keep the three elongated pale openings, the asymmetric cluster of four small white spots between the middle and rear openings and the turquoise rim aligned to the same parts of the dome. The pattern turns with the head. Moving highlights and drifting spores are separate from these markings.

---

## 7. Kirt Requirements

- **7-A.** Kirt is the **aggressive huntress / strike force** of the circle.
- **7-B.** Her design must read as **toxic punk bio-archery**, not noble ranger classicism.
- **7-C.** Her palette must strongly feature **black, violet, neon green, and venomous fungal contrast**.
- **7-D.** Her silhouette must preserve the canon identity markers: **high aggressive hair, Ramaria-style antler growths, sharp cropped combatwear, and bow-led combat posture**.
- **7-E.** Her weapons and effects must reinforce **predatory fungal ballistics**: spore-burst arrows, crystalline infection, parasitic or toxic follow-through.
- **7-F.** Her environment must read as a high, dangerous defense platform with **traps, trophies, target walls, and lookout energy**.

---

## 8. Dalamar Requirements

- **8-A.** Dalamar is the **entropy emissary / digestive force of the system**.
- **8-B.** Her design must communicate **silence, reduction, ash, and immaculate controlled decay**.
- **8-C.** Her palette must remain anchored in **white, black, gray ash, muted mold-green, and corpse-porcelain contrast**.
- **8-D.** Her face must preserve the canon porcelain markers: **white skin, black sclera, green-yellow fungal sparks, erased white lips, and severe symmetrical eye treatment**.
- **8-E.** Her silhouette should feel **narrow, severe, still, and ceremonial**, with visual restraint stronger than the other heroines.
- **8-F.** Her signature props and spaces must reinforce entropy ritual: **entropy scepter, ash censer, silent crypt, obsidian throne, dust archive**.

---

## 9. Axylin Requirements

- **9-A.** Axylin is the **fermentation alchemist / energetic engine** of the group.
- **9-B.** Her design must read as **volatile, clever, warm, and asymmetrical**, not orderly or courtly.
- **9-C.** Her palette must prioritize **amber, ginger, caramel, honey-orange, glass highlights, and warm fermentation glow**.
- **9-D.** Her face and styling must preserve the canon markers: **cream-toned skin, black sclera, honey-orange eyes, tousled red hair, and experiment-worn makeup**.
- **9-E.** Her tools and accessories must emphasize **alchemy in a fungal world**: bubbling retorts, fermentation bombs, living ingredients, improvised belts, and stained workwear.
- **9-F.** Her design package includes **Ginger**, the living ginger-root companion, as a recurring support motif when the scene allows.
- **9-G.** Her environment must read as warm, pressurized, aromatic, and biologically active: **amber grotto, elastic entry membrane, vessels, brews, and fermenting materials**.

---

## 9.1. Morra

[Owner description](characters/morra.md) · [Game profile](../app/shared/character-styles/morra.json)

- Morra is an independent wanderer. She admires Dalamar’s work and studies memory. She serves no one. Noxes follow her freely.
- Preserve blue-black skin, dusty-rose hair, pointed elf ears, a slight smile and a tiny figure beneath a disproportionately large living black fly agaric cap. Track the same round spots across all poses. In daylight they are almost black. In the dark they glow deep crimson before the gills light her face. The glow is steady in calm, pulses with curiosity, intensifies with anger and travels in waves during strong magic.
- The living sample pouch belongs on the belt. The Black Hyphae Wreath, Silent Forest Bell and Mask of Silence are lore objects. Keep the calm silhouette readable without displaying every artifact at once. Do not reuse the previous flame crest, orange armor or spear.

## 9.2. Corven

[Owner description](characters/corven.md) · [Visual reference](characters/corven-reference.png) · [Artist and reviewer profile](../app/shared/character-styles/corven.json) · [Library portrait](../web/public/portraits/corven/default.png)

- Corven travels alone and plays for lives already drawing to a natural close. Her music accompanies the transition. Show quiet attention and a gentle breath. Avoid the imagery of an executioner or a death cult.
- The [three-pose reference](characters/corven-poses.png) governs new art. Use cool violet cloth with indigo shadows, sparse copper stitching and leaf veins on the shoulders. From left to right, she plays with both hands, cradles the horn diagonally at rest and carries it bell down while walking. The earlier library portrait retains its original palette.
- Keep the pale face and grey-green eyes visible inside the violet hood. The copper mask follows insect wing veins from the nose to the temples. Preserve the upper arcs, lower forks and hanging drops when the head turns. Repeat the branching veins on the overlapping dry-leaf mantle.
- The Black Requiem is a dark chanterelle horn. Its fluted bell releases a thin drift of grey-lilac spores. Echo of Ash is a dim seed-shaped reliquary on her right hip. It holds traces of a place after the music ends. Keep the two objects distinct.
- [Selected graphic chibi](reference/home-field/corven/graphic.png) governs all chibi views. Match the peaked hood and seam, open mask forks, shoulder veins, pale lavender V collar, angular cuffs and diagonal belt. Keep the long repaired leaf and lantern on her anatomical right through turns. [A](reference/home-field/corven/A.png) and [C](reference/home-field/corven/C.png) demonstrate playing and stepping only.
- The [dry-leaf study](reference/home-field/corven/dry-leaves.png) shows the earlier travel-worn hem study. Keep the chipped longer leaf with two copper stitches on her right and curl the opposite hem. Use broad matte planes with irregular edges. Leave room for the elbows and boots. Preserve the facial and shoulder landmarks of B.
- For small sprites check the mask, hood and flared bell at 80 px first. Simplify the internal filigree while keeping both eyes and the stepping foot readable. Follow the [motion reference](character-motion.md). Render the portrait on paper and sprite sheets on transparent backgrounds.

## 10. Group Consistency Rules

- **10-A.** The cast must feel like **one coherent set** when shown together, with coordinated world logic and non-overlapping roles.
- **10-B.** Shared motifs across the cast should include fungal biology, black-tree world logic, spores, symbiosis, and organic magic.
- **10-C.** Individual differentiation should come from **role, silhouette, material palette, and magical function**, not from abandoning the shared mushroom-elf identity.
- **10-D.** Any new depiction, prompt, render, UI portrait, or dossier image that contradicts these design rules is a **canon bug** unless the requirements doc is updated in the same change.
- **10-E.** Within each hero and skin, preserve the identity of surface patterns across field and battle tiles. Match count, shape, spacing and order of visible marks relative to seams, edges and other landmarks. Perspective and occlusion may hide or shorten marks. Reject marks that slide, swap sides, disappear or multiply between poses without a change of view. Check idle against every pose and the loop seam.
  - Owner exception for the [six registered default field sheets](arena-plan.md#release-roster) only. Small motif variations including Kirt’s left-profile shorts are accepted for these hashes. Keep matching patterns for future exports.

---

## 11. Home Field Chibi Requirements

See the [shared motion and state map](character-motion.md) for field and arena slots and separate recap illustrations.

- **11-A.** All six heroes follow [the field style standard](home-field-chibi-style-reference.md). Keep the top of the head visible and feet planted in the elevated camera.
- **11-B.** Soft hand-drawn elevated 2.5D field chibi with childlike features, a youthful rounded face and expressive eyes in the hero’s own portrait color. Head about half the visible height, overall width roughly 60–65% of height excluding accessories (guides only). Slim body, visible waist, readable arms and both legs, planted feet, simple masses and a warm dark outline. Target 80 CSS px visible height on mobile, check 76–92 CSS px with 64x64 frames. The temporary 52px mushroom sets no scale. Preserve age and appearance outside Home Field.
  - Apply the [silhouette review](home-field-chibi-style-reference.md#silhouette-review) to manual studies, retries and derived combat poses. Compare apparent age, face, head size and leg length at the same visible height before evaluating gait. A successful step cannot compensate for a more mature or elongated silhouette.
- **11-C.** For Home Field, the canonical game portrait takes precedence over prose and older chibis for visible identity, including the simplification of §5-D. Thalla uses web/public/portraits/thalla/default.png. Keep Thalla’s bronze skin, short white hair, golden eyes, long pointed elf ears, white fan mushrooms on her shoulders and a light outfit with a dark waist. Keep her head uncovered and her lantern attached to one hand as in B.
- **11-D.** Chibi character frames must be character-only alpha sprites. Grounding shadows belong to a shared separate `chibi_shadow` renderer/asset layer, not baked into every frame.
- **11-D1.** Static Home retains the same top controls, bottom hero panel and Arena action as the walkable scene. Keep background art subdued, hide movement hints and avoid placing interactive targets behind a loading message. Provide an accessible retry for a failed scene without interrupting play.
- **11-E.** Home Field chibi rows must show simple real idle/walk motion. Idle columns `0-1` are a two-frame normal-to-little-bob/squish loop: frame `1` moves/compresses only `1-3px` and remains standing, not crouched, seated, or deeply squashed. Walk columns `2-7` are a walk lane: aim for `4` meaningful poses plus optional holds/in-betweens, not six important poses. A mechanically valid sheet with duplicated idle frames, one replicated walk pose, weak outline, low contrast, or blurry downscaled sticker quality is not enough for approval.
  - For the [same six versions](arena-plan.md#release-roster) the owner accepted the current two idle poses including directions with detail motion but zero silhouette height change. Review new hashes against the full criteria.
- **11-F.** Preserve eye color and expression at phone size. Keep cheeks round and the mouth and nose simple. Avoid glossy white eyes or portrait-level detail. Keep B’s lantern attached to the same hand throughout. The carrying arm may move less. Verify free-arm counter-swing, alternating leg contacts and weight transfer, stable planted feet without sliding and seamless loops in all four directions. Lantern sway alone never counts as a step.
- **11-G.** A chibi candidate is not approvable from the spritesheet alone. It must pass a composed Home Field screenshot review next to approved grass, props, and entrances. If the sprite looks like a different renderer, a pixel-art asset, a busy ornate fantasy sprite, a featureless beige doll, a static fake-walk sheet, or a human with a mushroom hat, it must remain `rejected` or `needs_regen` and must not ship as production art. Follow docs/home-field-chibi-style-reference.md and style.chibiFit for all six field heroes. Use built-in image_gen locally without asking again. Open both with view_image, log both SHA-256 hashes and attach via referenced_image_paths in order. Game portrait first, then selected B.png with handheld lantern for Thalla or neutral A.png for everyone else. C.png guides expression only. Stop if either input is missing. No paid API or public writes. After generation compare the raw generated source, repaired source, final candidate and composed mobile preview using 64px frames against the same portrait. Record matches and losses per anchor. An independent reviewer must reopen both inputs, verify both paths, SHA-256, attachment evidence and mobile likeness. Block missing proof and mark identity drift needs_regen. Compare concepts on the mobile field at 76–92 CSS px visible height. Record visibility at both ends. The old 52px marker sets no display rule. Keep 64px frames.

---

- **11-H.** The [arena road](arena-exterior-art.md) shows the first north-facing idle of the selected default hero at its original resolution. Anchor the feet to the path above the HUD. Pack directly from the approved panel before the walk-sheet resize. Verify the source hash and compare the reduced cell with the approved 64 px idle. Inspect native viewport screenshots, including phone size. A rescaled gallery alone cannot certify sharpness. Keep the pilot sheet isolated and omit the figure for unapproved looks.

## 12. Run Recap Chibi Illustrations

- **12-A.** Use the [paired illustration workflow](run-recap-chibi.md) for each playable hero, including future additions. These are static illustrations for a completed run. Section 11 still governs field sprites. The recap may use youthful chibi proportions without changing the hero’s canonical portrait or age.
- **12-B.** Depict the fighter who finished this run for the viewing player. Verify the original game portrait and the selected chibi reference visually before generating either pose. Preserve the same face, hair, skin, eye colour, costume and signature features across the pair.
- **12-C.** Defeat shows the hero kneeling with head bowed, shoulders lowered and hands resting naturally. Express disappointment without injury. Pair the pose with a readable red title, a short reason, replay when available and a clear retry action.
- **12-D.** Victory shows the hero standing confidently with hands on hips, elbows out, chin raised, a triumphant smile and a small star-shaped reflection in each visible eye. Retain the iris colour and pupil. Use a gold title and lead with earned rewards. Preserve the positions of the actions across outcomes.
- **12-E.** Keep personal accessories recognizable. Thalla may set her lantern beside her in the recap so her hands are free. This exception applies only to these still illustrations. Never transfer her lantern or likeness to another hero.
- **12-F.** Confirm each outcome through words, posture and emphasis even without colour or animation. Keep a neutral presentation for other endings. Never substitute a different hero when art or identity is missing.
