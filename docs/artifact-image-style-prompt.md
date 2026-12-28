# Artifact Image Style Prompt

Use this file as the shared style base for production artifact bitmaps.

Per-artifact purpose, motivation, type, and visual target live in [artifact-image-reference.md](artifact-image-reference.md). Use this style prompt for shared art direction; use the reference doc for item-specific intent.

These images are **small inventory icons**, not character illustrations. They must be simple, readable, and shaped to the artifact footprint. The goal is a clean Backpack Battles-style puzzle item: one clear ornament image rendered as a continuous overlay above the grid cells.

## 2026-04-28 Review Direction

The approved direction from the bitmap review is simpler than the first full production pass.

Use `spore_needle` as the control for contour, scale and clarity. Choose the closest additional style example for the target from this set:

- `web/public/artifacts/ferment_phial.png`
- `web/public/artifacts/flash_cap.png`
- `web/public/artifacts/kirt_venom_fang.png`
- `web/public/artifacts/settling_guard.png`
- `web/public/artifacts/spore_lash.png`
- `web/public/artifacts/spore_needle.png`

What works in those examples:

- chunky compact silhouettes that read at one glance
- one clear object, not a small scene or specimen
- thick dark contour around the whole object
- broad cel-shaded color blocks
- simple warm highlights, spots, or beads
- very little texture
- no scratchy edge noise
- no realistic bark, dirt, mushroom, leather, or stone rendering

Simplify secondary decoration while keeping both per-ID tests readable at the smallest review size. These icons sit over pale rounded inventory cells, with a CSS drop shadow already added by the UI. The bitmap itself should not try to provide atmospheric lighting, cast shadow, grit, or realistic material depth.

Before each attempt open the control, the selected example and the current target PNG if present. Compare any proposed restoration with its Git original. After the owner selects a pilot, include that exact version for the relevant family before expanding the batch. Keep the existing target as comparison evidence even if it is defective. Exclude the paw-like living_bark_latch with a loose ring from generation inputs.

Attach the control, example and applicable selected pilot as actual image inputs via `referenced_image_paths` in that order. State what each guides in the request. Attach a prior drawing for shape only if it preserves the required silhouette. Log ordered paths, roles, SHA-256 hashes, actual prompt and attachment evidence with the candidate. Give the reviewer the same files to reopen and verify. Stop on missing required inputs, mismatched hashes or missing attachment proof. The PDF ornament descriptions below explain style history. Their files are optional and their backgrounds do not transfer.

## Core Style

Generate one isolated artifact icon.

Visual style:
- readable mushroom-world inventory object
- inspired specifically by `top-right-mushroom.jpg` and `bottom-left-mushroom.svg`, not by detailed character art
- chunky silhouette with broad cel-shaded planes that distinguish overlapping parts
- thick dark brown or near-black contour, like `top-right-mushroom.jpg`
- large color regions with distinct material edges
- simple layered highlight shapes, not painterly rendering
- use flat color by default; soft internal gradients are allowed only when broad, smooth, and secondary
- optional tiny dot clusters only like `top-right-mushroom.jpg`, kept sparse and near spots/seams
- high contrast between object and transparent background
- 2-4 main colors only
- one clear main silhouette
- limit decorative accents to one or two. Preserve structural edges and supports
- required details must survive when the WHOLE item fits a 32 px square. A 1×2 PNG gets at most 16×32 px before transparent padding. Use broad contrasting parts and a clear gap at the working joint. Remove decoration before sacrificing that gap.
- Before drawing, describe how the parts work together. Trace the flow from source through opening to receiver, follow a strap to both anchors, or check where a hook catches. Reject impossible overlaps, sealed inlets and floating attachments. For a solid or magical object use its defining material or effect instead of inventing a mechanism.
- no busy painterly texture
- no realistic light/shadow modeling
- no sketch scratches
- no construction lines
- no paper texture
- no gritty natural texture
- no glossy bevels or rendered loot-icon shine
- no fine hatch marks, cracks, pores, fibers, bark grain, soil speckles, or dense bubble fields
- no loose particles outside the object silhouette unless the artifact itself is a contained glow/spark item
- omit tiny decorative details

The icon should look good when each grid cell is small. If a required detail disappears, simplify its surroundings and broaden it.

Footprint fill rules:
- the artifact silhouette must fill most of the footprint, not sit as a tiny emblem in the center
- 1x1 icons should fill about 72-88% of the cell on both axes
- multi-cell icons should fill about 82-94% of the total footprint along their main axis
- the visible non-transparent silhouette should cover at least about 28% of a 1x1 canvas
- the visible non-transparent silhouette should cover at least about 18% of every occupied cell in multi-cell artifacts
- leave a narrow but visible outer padding band for transparent margins and the game's cell border
- the object must be fully inside the canvas with no cropped outline, no edge-touching alpha, and no side that looks shaved off
- every occupied cell must contain a readable part of the same continuous object
- for tall 1x2/1x3/1x4 artifacts, the image must remain visually connected across row boundaries
- for wide 2x1/3x1 artifacts, the image must remain visually connected across column boundaries
- avoid small separated symbols, repeated mini-icons, thin diagonal sticks, or a large blank area in any occupied cell

Important: do not make long skinny objects that only occupy a diagonal strip. Even needles, fangs, blades, lashes, and hooks must be stylized as chunky mushroom ornaments with a broad cap, head, guard, plate, glow body, ribbon, or aura integrated into the silhouette. The item may point diagonally only when its silhouette still fills the cell.

## UI Fit Rules

The app renders each bitmap as `background-size: 100% 100%` over the artifact footprint. The cells behind it are pale cream rounded squares with a subtle green tint and the UI adds its own drop shadow.

Prompt for artwork that works in those conditions:

- clear outside contour first, internal decoration second
- medium-to-dark outline so the object separates from cream cells
- saturated mids rather than pale low-contrast colors
- no object shadow baked into the PNG
- no soft glow spreading outside the silhouette
- no tiny transparent gaps inside a 1x1 icon unless the gap is the main shape, such as a ring
- avoid beige-on-cream and moss-on-cream low contrast
- avoid realistic material colors if they make the object look muddy at mobile size

For 1x1 items, prefer one bold connected silhouette. For small fangs, needles, shards, phials, seeds, and caps, the head/body should be chunky enough that the icon still reads when the cell is thumb-sized.

## Visual Classification

Every artifact has two visual signals:

- **Role color**: the artifact's gameplay class. Damage reads amber/red, armor reads moss/green, stun reads gold/yellow, and bags read container/canvas/bark.
- **Shine tier**: the artifact's coolness/specialness. Plain items are matte, bright items get one strong highlight, radiant items get richer contained shine, and signature items get the most distinctive emblem-like highlight.

Use role color and shine tier together. The role color must be readable at a glance, while shine must stay inside the silhouette and communicate specialness without adding particle noise.

Classification source:

```text
app/shared/artifact-visual-classification.js
```

Prompt rule:

- Never let shine override role color. A radiant armor item is still moss/green first, shiny second.
- Never use loose particles, baked cast shadows, or large outside glow as the shine signal.
- Use broader highlights, stronger saturation, or a small contained rim accent for higher shine tiers.
- Signature artifacts may use one distinctive emblem accent, but still only 2-4 main colors.

## Reference Style Cues

Use these visual cues from `top-right-mushroom.jpg`:

- heavy dark outline around the whole silhouette
- bold red/rose cap areas made from large flat shapes
- darker red shadow planes inside the cap, not realistic shading
- pale blue-white oval spots with thick dark outlines
- tiny dark dot clusters near spots, used sparingly
- a muted violet-gray stem with only a few simple internal strokes
- graphic vector look on white background

Use these visual cues from `bottom-left-mushroom.svg`:

- rounded mushroom clusters with smooth simplified forms
- blue, cyan, pale teal, cream, and white gradients
- soft radial highlight areas, but still vector-clean
- dark brown contour lines, not thin black sketch lines
- no gritty texture and no realistic material rendering

Shared reference rules:

- heavy dark outline around the whole silhouette
- bold flat or softly graded color regions
- simple internal contour lines, usually dark and sparse
- smooth highlight blobs instead of complex texture
- simple stems with 2-4 internal strokes
- no realistic depth, no photographic material, no soft cast shadow
- keep the contour clean against both light and dark surfaces

For generated artifacts, translate these cues into the artifact material. For example:

- amber items use flat amber/orange shapes with dark contour and one cream highlight.
- bark/armor items use curving brown/green layers with a dark contour and a small exposed cut where a layer curls back.
- stun items use pale gold/yellow-green shapes with simple contained glow marks.
- bags use flat cloth/bark silhouettes with dark outline and one or two stitch/spot accents.
- any mushroom-cap-like item may borrow the red cap, pale oval spots, and dot-cluster language from `top-right-mushroom.jpg`.
- any mist/veil/glow item may borrow the soft blue/cream rounded gradient language from `bottom-left-mushroom.svg`.

## Shape Grammar

The artifact artwork must follow the footprint direction strictly. Do not let image generation invent diagonal or organic compositions when the footprint needs a straight icon.

### 1x1 Single Cell

Use one centered compact object. Preserve gaps that define the working silhouette.

Rules:
- centered object
- fills about 72-88% of the cell on both axes
- visible silhouette covers at least about 28% of the canvas
- clean outline
- no long skinny diagonal line; blade/needle items need a broad cap, guard, glow body, ribbon, or ornament mass
- no large empty corners caused by a thin object
- no floating secondary pieces

Good shapes:
- small cap
- shield plate
- shard
- ring
- seed
- puffball
- compact fang
- chunky capped needle
- short broad blade

### Horizontal Rectangles: 2x1, 3x1

Use a strictly horizontal object.

Rules:
- main axis must be left-to-right
- object should be close to a straight band, blade, cap, strap, gill, branch, or whip
- left cell and right cell must both contain meaningful parts of the same object
- avoid tall central blobs that make one cell look empty
- avoid strong diagonal composition
- avoid vertical dangling details outside the footprint

Good shapes:
- horizontal mushroom cap
- straight fang/whip/strap
- braided band
- crystal lattice bar
- gill fan stretched horizontally
- log/stem segment

### Vertical Rectangles: 1x2, 1x3, 1x4

Use a strictly vertical object.

Rules:
- main axis must be top-to-bottom
- object should be close to a straight column, vine, fang, shard, sac, veil, or stem
- every occupied cell must contain a visible continuation of the same object
- the top cell and bottom cell must both read as parts of one object, not separate small icons
- fill 82-94% of the canvas height and 70-88% of the canvas width
- avoid wide side branches
- avoid diagonal pose
- avoid large empty middle cells

Good shapes:
- long fang
- hanging sac
- vertical shard
- falling dust veil
- straight vine
- cap-and-stem column

### Square Blocks: 2x2, 3x3

Use one centered blocky object.

Rules:
- object should fill the square footprint evenly
- silhouette should be broadly round, shield-like, pouch-like, cap-like, or block-like
- all four quadrants should contain meaningful image content
- avoid thin diagonal items that leave two quadrants empty
- avoid complex scenes

Good shapes:
- large cap
- shield shell
- truffle bulwark
- satchel body
- charged orb
- starter bag

### Irregular Bag Masks

Use a simple bag/container silhouette that reads as the intended mask shape without treating the mask as a hard clipping stencil.

Rules:
- the object must be designed for the mask shape, not a normal bag pasted into it
- occupied cells contain solid connected bag/body material
- empty cells are placement holes, not required transparent art holes
- mild organic overhang, straps, stitching, or rounded material may enter empty cells when it keeps the icon continuous
- no straight rectangular cutouts, no obvious stencil edges, and no loose noise in mask gaps
- use straight horizontal/vertical mass where the mask is straight, but keep edges hand-drawn and rounded

Mask-specific guidance:
- T-mask (`trefoil_sack`): straight three-lobed top bar plus centered lower lobe.
- L-mask (`birchbark_hook`): horizontal top bar with a straight left downward hook.
- J-mask (`hollow_log`): horizontal top bar with a straight right downward hook.
- S-mask (`twisted_stalk`): upper-right bar connected to lower-left bar through the middle.
- Z-mask (`spiral_cap`): upper-left bar connected diagonally/stepped into lower-right bar, but still simple and readable.
- 1x4 vine (`mycelium_vine`): straight vertical vine, not a twisting scenic plant.

## Placement Image Rules

The generated bitmap is the **placement image** used by the grid.

- It must be one full image for the artifact footprint.
- The UI renders this bitmap once as a continuous overlay above the occupied cells.
- Do not draw separate repeated icons per cell.
- Do not draw grid borders.
- Do not draw cell backgrounds.
- Do not include the bag-cell outline; the game UI already draws cell borders.
- The artifact itself should be readable at cell size, with a clear silhouette in every occupied cell.

## Background And Transparency Workflow

For all new sources and retries set `transparent_background: true`. Request native RGBA with clear margins and open gaps. Exclude opaque mattes, chroma keys, painted checkerboards, ground planes, reflections, contact shadows, frames, labels and watermarks. Follow [source and export](artifact-bitmap-todolist.md#source-and-export) before accepting the result.

## Family Language

Damage:
- amber, orange, red, burnt sienna, dark brown
- simple sharp silhouettes
- fangs, blades, caps, lashes
- use the red amanita ornament language when possible: dark outline, flat red/orange planes, cream highlights, small pale spots
- prefer compact weapons with a bold head, guard, cap, or charm mass over thin blades

Armor:
- moss green, bark green, muted stone, cream
- rounded protective silhouettes
- plates, shells, shields, rings, bark, moss
- follow the curve of bark layers with restrained highlights. Reserve angular facets for fractured stone
- avoid realistic dirt, roots, pores, rough shell texture, and muddy beige/green blends

Stun:
- pale gold, yellow-green, electric olive, smoky cream
- simple contained glow shapes
- puffballs, sacs, gills, dust veils, sparks
- use flat pale-gold shapes with dark outline, not neon VFX or complex particles
- glow must stay mostly inside the silhouette

Bags:
- one distinct bag color plus warm canvas/leather/bark
- clean container silhouettes
- stitched pouches, bark hooks, logs, vines
- use the same thick-outline ornament style, with simple stitch marks or oval patches
- do not render realistic leather grain, textile fuzz, bark texture, or loose fibers

## Negative Prompt Checklist

Avoid:
- character concept art
- detailed paintings
- realistic props
- complex perspective
- glossy rendered mobile-game loot icons
- soft airbrushed highlights
- photorealistic mushrooms
- diagonal composition unless the artifact is explicitly a needle/blade
- paper background
- shadow
- text
- watermark
- grid/cell separators
- separate repeated icon per cell
- lots of particles
- thin loose strokes around the icon
- noisy sketch halo
- complicated tiny ornament detail
- colors blending into transparency
- generic fantasy RPG item icons
- shiny gold bevels
- dense bubble fields
- realistic bark/soil/stone/leather texture
- gritty natural specimen rendering
- complex highlights that make the icon look wet or metallic
- more than two small accent types on one icon

## Prompt Attachment

Write the actual [per-ID brief](artifact-image-reference.md#shared-contract), reference roles, displayed shape and [classification](artifact-visual-classification.md) into the request. Include these shared instructions with them.

```text
Draw one complete, connected Mycelium inventory object on native transparent RGBA. Leave clear padding around the uncut dark contour. Keep both the identifying lore feature and the silhouette obvious inside a 32 px square for the entire object. Copy the functional connection and rejection condition from the visual target. Show the working gap, attachment and correct foreground edge. For fasteners, show both anchors and the catch at thumbnail size. Show which lip overlaps, how it releases and which edges would separate. Show how the material works through the silhouette, such as a taut loop or a bending layer. Follow the growth of bark with flowing curves. Keep any chip or exposed cut local to the edge. Avoid low-poly facets on organic forms. Avoid molded plastic gloss and fine surface noise. Use broad cel shading, high contrast, the specified role color and one or two broad contained accents for shine. Follow the displayed footprint across cell boundaries. Keep irregular bag edges organic. Omit grid lines, rectangular mask cuts, text, backgrounds, cast shadows, external glow, realistic textures and loose particles.
```
