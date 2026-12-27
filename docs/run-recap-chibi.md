# Run recap illustrations

[Design §12](design-requirements.md#12-run-recap-chibi-illustrations) applies to the finished run. This workflow covers Thalla, Lomie, Axilin, Kirt, Morra, Dalamar and future playable heroes. Ship each pair together. Track unillustrated heroes as pending until their own review passes.

## Before generating

Share the [recap state mapping](character-motion.md#run-recap) and [interactive reference](character-motion.html) with the artist and reviewer. Include the selected outcome and its pose directions in the actual prompt.

Check the hero’s [game profile](../app/shared/character-styles/) for identity details and corrections. Follow the pose directions below for the recap.

1. Resolve the hero ID and open the actual game portrait in [portraits](../web/public/portraits/) with view_image. Consult the [design requirements](design-requirements.md) and [character prompt template](character-image-prompt-template.md). Record visible identity anchors, including the silhouette, face, hair, ears, skin, iris colour, fungal features, costume, materials and personal accessory.
2. Open the approved chibi design for this hero with view_image. Thalla uses [B with lantern](reference/home-field/thalla-young-concepts/B.png). When another hero has no approved chibi yet, use [neutral A](reference/home-field/thalla-young-concepts/A.png) only for proportions and brushwork. The hero’s own portrait controls identity. Never borrow Thalla’s colouring, ears, white fringe, clothing, mushrooms or lantern. Obtain missing references before generating.
3. Record paths, SHA-256 values and actual attachment order. Supply both images to each built-in image_gen call via referenced_image_paths. Identify each reference by role in the prompt. Use the same pair for both poses. Keep generation local and use the existing authorization for built-in generation. No paid API or public upload.
4. Render two separate transparent, full-body stills. Use soft painted shapes, a warm dark outline, a youthful face, a large head and a slim readable body. Keep the whole silhouette and accessory in frame. Separate the backdrop, title, particles and controls from the art. No embedded text, paper rectangle, alternate character or walking frames.

## Direct both poses

- **Defeat.** Both knees on the ground. Lower the head, shoulders and gaze. Hands relax on the lap. Keep the face readable, quiet and uninjured. A resting accessory can reinforce the mood.
- **Victory.** Plant both feet, place both hands on the hips, raise the chin and smile. Give each visible eye a small four-point star catchlight. Keep the pupils and characteristic eye colour visible. Place a carried prop beside the hero when necessary. Preserve the hero’s own anatomy and personality.
- Keep the same costume, palette, hair part, accessories and visual scale. No stretching a standing pose into a kneel. Leave the field sprite and canonical portrait unchanged.

## Acceptance before enabling a hero

- Resolve the outcome for the viewing player from the settled run, including challenges. Verify both participants, a last round that differs from the run result, reload and a later change of active hero. Never choose art from the current roster selection alone.
- Use a reviewed pair only for the matching fighter. Missing art, an unsupported appearance or an unknown ID must degrade gracefully to the correct existing portrait or a neutral forest scene. Neutral endings do not use a win or loss pose.
- Check the actual window in RU and EN at 348×620, 375×667, 390×844 and desktop, with enlarged text, Telegram insets and reduced motion. At normal zoom verify pose, eye highlights, expression, extremities, accessory, alpha edges and legible title. Keep the primary action reachable and the reward amounts clear. Check the words and composition without relying on colour.
- Save both prompts, source and delivery hashes, the reference order and paired screenshots. An independent reviewer opens both references, both results and the composed mobile views. Record any lost anchors. Fix identity drift, cropped art or mismatched outcomes before enabling the pair. Verify the pilot assets stay out of the ordinary build.

## Thalla example for H17

Built-in image_gen, transparent background. Both calls used these inputs in this order.

1. [Thalla B](reference/home-field/thalla-young-concepts/B.png) — `adfedd2b658ad5d971df2deefacc5d142919e846dcb6c105244bc31a881dfaa4`
2. [Game portrait](../web/public/portraits/thalla/default.png) — `114acdb63ca5c1c0355bb3d0dec3b4a475f789c37bc8e847a6a2949f0d71ab95`

The final prompts concatenate the common paragraph and the matching pose paragraph. The hashes below identify the original generated PNG files before delivery encoding.

### Common paragraph

Create a single isolated transparent game illustration of Thalla. Reference 1 is the approved chibi design B, match exactly its compact, slim childlike elf proportions, handmade watercolor gouache texture with warm dark brown ink edges, ivory asymmetric short fringe, bronze skin, long pointed ears, golden hoop, golden eyes, white oyster mushroom fan pauldrons, cream gold-trimmed wrap robe and brown boots. Reference 2 is canonical identity only. No adult proportions. Fully clothed, completely wholesome. For a 145px-tall illustrated mobile game result, clean readable silhouette, simple confident shapes. Whole body including ears and boots inside canvas with 5 percent breathing space, face in slight three-quarter view toward viewer left. Transparent outside figure, no floor, no lettering, no frame, no scenery, no other characters.

### Defeat

Defeat. Resting on both knees, boots tucked behind, head bowed with eyes gently closed and drooping shoulders, hands relaxed on lap, exhausted but safe. Dim gold mushroom lantern resting upright immediately beside her at viewer right. Express quiet disappointment, not injury. Clearly kneeling, show bent knees.

SHA-256 `55d7e415f1008971101e92d5103fc972bf8eadb9282c51b4a5b357ba8da380d6`

### Victory

Victory! Proud power pose standing with feet firmly planted wide, BOTH hands on hips, elbows angled out, chin lifted, cheerful triumphant grin, large open golden irises EACH with a bright four-point star catchlight. Preserve dark pupils. Brightly glowing gold mushroom lantern placed on ground next to her right boot at viewer right. No floating stars.

SHA-256 `bf54d91b5df74fc49cb1bb9f0e644d676c8d338ff0ac15cb49a6314113eea99b`

### Pilot files

- [eliminated](../web/src/home-field/recap/thalla-eliminated.png) — `bead5adef51822fc065e27b73591fc47bfa7914ccd115b95b2653a175b8ec101`
- [cleared](../web/src/home-field/recap/thalla-cleared.png) — `a8c8bcd39dfce83ed03009282fe12f9e4506efaf0a81912cc5a464af21d193b7`
