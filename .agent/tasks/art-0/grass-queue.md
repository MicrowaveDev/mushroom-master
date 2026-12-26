# Home Field — Grass Family Imagegen Prompt

Workspace root: /Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0
Generation mode: shared grass-family meadow source
Emits one imagegen prompt and one producer command for: grass_base_01, grass_base_02, grass_flowers_01

Save the raw imagegen output exactly here:
  .agent/home-field-workspace/raw/grass_family_meadow.source.png

After saving the raw source, run:
  npm run game:home-field:produce-family -- --family=grass --candidate
If the focused sheet still shows blocky value transitions, rerun the same raw source with at most these fallbacks before review:
  npm run game:home-field:produce-family -- --family=grass --candidate --plan=lower-band
  npm run game:home-field:produce-family -- --family=grass --candidate --plan=upper-band

Then run:
  HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:validate -- --ids=grass_base_01,grass_base_02,grass_flowers_01 --check-files --check-connectors --check-review
  HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:sheet
  HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:grass-family-sheet
  HOME_FIELD_ASSET_ROOT=.agent/home-field-workspace/candidates/grass-family/latest npm run game:home-field:adjacency
  npm run game:home-field:preview -- --scope=grass
Do not overwrite web/public/home-field/terrain/ until explicit human approval. Candidate preview screenshots use Playwright route interception and are safe before promotion.

---
Use the imagegen skill to create a candidate game home-field bitmap; do not approve or overwrite app assets.

## Subject
One large production-quality candidate 2D top-down meadow source image for a reusable game-hub grass tile family.

## Required output
Create one continuous 3x2 or 4x3 dark-green meadow patch, at least 1024x768 if the tool allows. This is NOT a final map screenshot and NOT three separate tiles. It is one shared source used to crop three coordinated 256x256 grass tiles. Use the same elevated top-down 2.5D camera, lighting, palette, brush scale, and texture density across the whole source.

## Home Field scale contract
Runtime terrain tiles are 256x256 cells in a 1792x1024 map. Grass is the stage for 64px chibis and 32-96px object-layer props, so terrain marks must stay small, sparse, and lower-contrast than characters and props. Do not change zoom level between crop zones. Do not make one region look like a different brush, camera angle, lighting pool, or asset scale.

## Composition
The whole image should be a quiet walkable ground plane: broad muted moss-green and fungal-teal color fields, soft low-contrast moss shadows, sparse hand-drawn grass strokes, and a few tiny yellow-green flecks. Keep most of the field open so 64px chibi feet and compact blob shadows stay readable.

## Crop zones the producer will use
- Center-left quiet area -> grass_base_01
- Center-right quiet area with the same value range -> grass_base_02
- Nearby lower-center sparse accent area -> grass_flowers_01

Make these regions feel like parts of the same meadow. Do not create separate lighting pools, borders, columns, square cells, diagonal bands, or different texture styles in each region.

## Hard constraints
- No paths, props, mushrooms, characters, signs, exits, horizon, sky, UI, text, vignette, or focal object.
- No dense grass texture, realistic grass blades, clover carpet, repeated stamp clusters, visible rows/columns, diagonal mottling, checkerboard distribution, or hard value bands.
- The source should look calm and slightly boring alone, but cohesive when the three crops are tiled together.
- Flowers must be tiny and sparse; object-layer props carry most foliage personality later.

## Style anchor
World: Mycelium fungal forest meadow with a cute dark occult storybook mood: cozy, eerie, ritual-woodland, playful danger, organic and bioluminescent. Inspired by modern cute-goth roguelite hub worlds without copying any specific game, character, logo, symbol set, or composition.
Palette: primary=deep moss green and muted fungal teal grass with chunky readable patches (#315f38, #456f3f, #244b35); accents=warm candle-amber bioluminescence (#d9902f, #f0bc54), muted violet ritual glow (#6e4aa5, #9d73c9), bone parchment neutrals (#e6dcc3), small blood-red/toadstool accents only as rare focal marks (#8f2f2a); shadows=soft warm umber and plum-brown shadows, never pure black (#2b201d, #332536)
Lighting: Moody dusk with a warm candlelit top-left key and soft violet fill. High readability over realism. Simple graphic light shapes, gentle vignette feeling, no harsh sun, no realistic hard cast shadows.
Outline: Bold clean storybook outline on props, exits, effects, and chibi: dark plum/umber linework, rounded and slightly irregular, close to black but warmer. Terrain usually has no hard outline; it uses broad flat color fields, soft edge transitions, and a few simple hand-drawn grass strokes.
Shape language: Cute-goth storybook shapes: chunky silhouettes, squat mushrooms, carved organic arches, rounded-but-sinister curves, simplified graphic clusters, clear negative space, sticker-like readability at small size. Prefer simple iconic shapes over delicate high-detail painting.
Texture/rendering: Flat-to-soft shaded 2D game art with cut-paper/storybook layering, minimal micro-detail, and visible hand-drawn strokes. Surfaces should feel graphic and intentionally simple, not photoreal, over-rendered, or noisy.
Terrain reference: For the home field floor, target a simple top-down cartoon forest meadow like a modern cute-goth roguelite hub: broad muted green ground, low-detail moss shadows, a few dark grass strokes, occasional small yellow-green marks, and lots of open readable space. Bushes, flowers, mushrooms, vines, gates, and decorative objects belong on separate transparent object layers, not baked into repeatable terrain tiles.
Production bar: Production assets must look like hand-authored game art, not script-generated placeholders. Terrain should be simple and quiet, but with tasteful color harmony, organic asymmetry, and no visible seams or wallpaper rhythm. Props carry most of the visual personality through bold silhouettes, transparent alpha, dark storybook outlines, compact blob shadows, and consistent scale against the chibi.
Scene fit: The composed screen should read like a real in-game hub screenshot: chibi mushroom-elf characters standing on a soft green meadow, with chunky dark-ink foliage and props around them. Grass is the readable stage, not the star. Object-layer bushes, vines, mushrooms, exits, and flowers frame the scene and create charm without making the walkable center noisy.
Chibi fit: Soft hand-drawn elevated 2.5D field chibi with childlike features, a youthful rounded face and expressive eyes in the hero’s own portrait color. Head about half the visible height, overall width roughly 60–65% of height excluding accessories (guides only). Slim body, visible waist, readable arms and both legs, planted feet, simple masses and a warm dark outline. Target 80 CSS px visible height on mobile, check 76–92 CSS px with 64x64 frames. The temporary 52px mushroom sets no scale. Preserve age and appearance outside Home Field.
Shadow style: Soft compact blob shadows under ground entities using semi-transparent warm umber/plum. Shadows are graphic and readable, not long or physically realistic.
Ambient: Sparse drifting spores, candle-amber motes, muted violet ritual glow, tiny fungal runes or abstract marks only when they are not readable text. Tone is cozy, eerie, magical, and playful — cute dark fairytale rather than horror.
Scale and camera: 2.5D top-down RPG hub camera, slightly elevated and orthographic-ish. Big readable objects, exaggerated proportions, mushrooms taller than the chibi, chibi feet clearly grounded.

Hard rejections:
- No medieval stone, no sci-fi, no urban props
- No bright cartoon colors, no neon, no rainbow palettes
- No high-contrast pure-black outlines or pure-white highlights
- No realistic photography or photoreal textures
- No realistic grass-blade detail, no soft generic fantasy painting, no over-detailed concept-art rendering
- No visible procedural/math pattern, repeated brush stamp, checkerboard-like distribution, or developer-placeholder geometry in production assets
- No direct copying of Cult of the Lamb characters, icons, cult symbols, UI, logo shapes, or exact art compositions
- No text in the images themselves — signposts are art-only; text is rendered at runtime
- No human-only figures with mushroom hats; chibis are mushroom-elf heroines with visible elf ears when ears are shown

## Save and report
Save only one raw PNG to .agent/home-field-workspace/raw/grass_family_meadow.source.png. Do not save separate per-tile raw PNGs for this grass run.
Final response must include this clickable Markdown folder link, not a backticked path:
Candidate folder: [open in Finder](/Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0/.agent/home-field-workspace/candidates/grass-family/latest)
Candidate field mobile: [mobile field screenshot](/Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0/.agent/home-field-workspace/review/home-field-candidate-mobile-clean.png)
Candidate field desktop: [desktop field screenshot](/Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0/.agent/home-field-workspace/review/home-field-candidate-desktop-clean.png)
