# Season Bitmap Production Todo List

Goal: every season rank emblem and run achievement has a real painted bitmap matching the artifact direction. The runtime renders the bitmap at fixed 192x192.

Canonical per-image purpose, motivation, type, and visual intent live in [season-rank-image-reference.md](season-rank-image-reference.md) and [achievement-image-reference.md](achievement-image-reference.md). Keep this file focused on production workflow, validation, and script-readable queue scaffolding.

Style guide: [`season-image-style-prompt.md`](season-image-style-prompt.md).

Production artwork rule: generate rank and achievement PNGs with imagegen from the prompts printed by `npm run game:season:next`. Do not create these bitmaps by screenshotting SVG/HTML/CSS/canvas templates, procedural glyphs, Puppeteer medallions, or any other deterministic drawing script. Scripts may be deterministic for prompt selection, raw-export processing, validation, review sheets, and provenance, but not for authoring the artwork.

Output paths:

```text
web/public/season-ranks/{rank_id}.png
web/public/achievements/{achievement_id}.png
```

Raw imagegen exports and processed candidates belong under `.agent/season-image-workspace/{raw,processed,review}/` (gitignored).

Use this command to get the next missing batch:

```bash
npm run game:season:next
```

The script skips entries whose target PNG already exists.

## Production Image Queue

The queue below is kept as workflow scaffolding for `npm run game:season:next`. The durable design references are [season-rank-image-reference.md](season-rank-image-reference.md) and [achievement-image-reference.md](achievement-image-reference.md); when changing per-image meaning or visual intent, update those references first and keep the queue aligned.

### Season Ranks

- [x] `bronze.png` - `bronze`, rank emblem. Warm copper medallion with a single cream cap-dot center; thick dark contour.
- [x] `silver.png` - `silver`, rank emblem. Cool steel medallion with two small white cap-dots side by side.
- [x] `gold.png` - `gold`, rank emblem. Rich gold medallion with a chunky ivory star at center.
- [x] `diamond.png` - `diamond`, rank emblem. Teal/cyan medallion with a faceted icy gem glyph at center.

### General Achievements

- [x] `first_ring_crossed.png` - `first_ring_crossed`, general achievement. Concentric mossy ring with a small step-mark glyph at center; parchment medallion.
- [x] `deep_run.png` - `deep_run`, general achievement. Descending mycelium root or stair motif inside a parchment medallion.
- [x] `three_caps_taken.png` - `three_caps_taken`, general achievement. Three small mushroom caps arranged in a triangle on a parchment medallion.
- [x] `season_bronze_spore.png` - `season_bronze_spore`, season-tier achievement. Small bright spore mote on a parchment medallion with a copper accent ring.
- [x] `season_silver_thread.png` - `season_silver_thread`, season-tier achievement. Single woven thread loop on a parchment medallion with a steel accent ring.
- [x] `season_gold_cap.png` - `season_gold_cap`, season-tier achievement. Small gold mushroom cap on a parchment medallion with a gold accent ring.
- [x] `season_diamond_node.png` - `season_diamond_node`, season-tier achievement. Faceted gem-knot motif on a parchment medallion with a teal accent ring.
- [x] `perfect_circle.png` - `perfect_circle`, general achievement. Closed wreath or full ring with a small gold accent.
- [x] `last_spore.png` - `last_spore`, general achievement. Single bright spore mote on a darker parchment medallion; bittersweet tone.

### Character Achievements

- [x] `thalla_spore_echo.png` - `thalla_spore_echo`, thalla character achievement. Soft green parchment medallion with a glow thread loop.
- [x] `thalla_sacred_thread.png` - `thalla_sacred_thread`, thalla character achievement. Sacred spore-thread knot on a soft green parchment medallion.
- [x] `thalla_circle_canticle.png` - `thalla_circle_canticle`, thalla character achievement. Soft green medallion with a complete thread circle and three small echo-spores.
- [x] `lomie_soft_wall.png` - `lomie_soft_wall`, lomie character achievement. Moss-cream medallion with a small soft wall-plate motif.
- [x] `lomie_stone_breath.png` - `lomie_stone_breath`, lomie character achievement. Moss-cream medallion with a stone-rim motif and breath line.
- [x] `lomie_ancient_bastion.png` - `lomie_ancient_bastion`, lomie character achievement. Moss-cream medallion with a rounded bark bastion and tiny root brace marks.
- [x] `axilin_volatile_brew.png` - `axilin_volatile_brew`, axilin character achievement. Purple-grey medallion with a bubbling phial glyph.
- [x] `axilin_ferment_storm.png` - `axilin_ferment_storm`, axilin character achievement. Purple-grey medallion with a storm-spore swirl glyph.
- [x] `axilin_cauldron_star.png` - `axilin_cauldron_star`, axilin character achievement. Purple-grey medallion with a chunky cauldron starburst and two bubbling motes.
- [x] `kirt_measured_rhythm.png` - `kirt_measured_rhythm`, kirt character achievement. Warm rust-olive medallion with a measured spear-mark glyph.
- [x] `kirt_clean_path.png` - `kirt_clean_path`, kirt character achievement. Warm rust-olive medallion with a clean fang or arrow-mark glyph.
- [x] `kirt_unbroken_cadence.png` - `kirt_unbroken_cadence`, kirt character achievement. Warm rust-olive medallion with an unbroken rhythm loop and broad spear notch.
- [x] `morga_first_bloom.png` - `morga_first_bloom`, morra character achievement. Bright spark-cream medallion with a small bloom flash glyph.
- [x] `morga_flash_trail.png` - `morga_flash_trail`, morra character achievement. Bright spark-cream medallion with a flash trail streak glyph.
- [x] `morga_sunburst_crown.png` - `morga_sunburst_crown`, morra character achievement. Bright spark-cream medallion with a sunburst cap crown and one bold flash stroke.
- [x] `dalamar_ashen_veil.png` - `dalamar_ashen_veil`, dalamar character achievement. Ash-teal medallion with a small veil-mote glyph.
- [x] `dalamar_entropy_bone.png` - `dalamar_entropy_bone`, dalamar character achievement. Ash-teal medallion with a broken crown-shard glyph.
- [x] `dalamar_null_crown.png` - `dalamar_null_crown`, dalamar character achievement. Ash-teal medallion with a hollow crown shard and dark quiet center.
- [x] `corven_first_breath.png` - `corven_first_breath`, corven character achievement. One bold pale lilac gust lifting exactly three spores over a copper arc. Cool violet parchment, indigo shadows and matte copper rim.
- [x] `corven_grove_echo.png` - `corven_grove_echo`, corven character achievement. Dark branch cross section with exactly two concentric copper growth rings like spreading sound waves. Cool violet parchment, indigo shadows and matte copper rim.
- [x] `corven_new_shoot.png` - `corven_new_shoot`, corven character achievement. Bright two-leaf green shoot rising from a split violet seed husk above a fan of gold mycelium threads. Cool violet parchment, indigo shadows and matte copper rim.

## Notes

- Season rank and achievement UI is PNG-only after the approved provenance pass.
- Do not trace, screenshot, rasterize, or otherwise convert old fallback SVG/glyph artwork into app-facing PNGs.
- Approved provenance metadata lives in `app/shared/season-image-metadata.json`.
- [Corven provenance](corven-achievement-provenance.json) records the exact native-alpha prompts, source hashes and approved comparison for all three badges.
