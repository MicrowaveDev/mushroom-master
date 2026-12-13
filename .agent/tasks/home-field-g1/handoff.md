# G1 → G2/G3 · #11

Choose cozy forest with floating controls. Open index.html#cozy, #minimal or #fantasy locally. Compare the six raw PNGs and matching JSON. Same character, gates, text and grass marker throughout.

| Direction | First action and legibility | Cost and clearance |
|---|---|---|
| Minimal | Ring is isolated and Thalla clear. Matching cream signs leave the portal light and wording to indicate availability. Dark quick action recedes into the desktop corner. | Fewest props and cheapest overlay. Empty flanks at 1440. Text ≥10.26:1. |
| Fantasy RPG | Strong battle emphasis competes with the movement cue. Hero remains visible but outlined signs, hint and menu share equal weight. | Desktop bar ends only 7 px above signs. Most rigid for localization. Text ≥7.81:1. |
| Cozy forest | Warm arch and matching button identify battle. Cool barred gate reads as unavailable. Bright hero silhouette between converging paths leads to a ring on grass, clear of gates. Green hint separates movement from battle. | Reuse existing foliage and compact Vue controls. Text ≥9.43:1. Limit edge density, especially beside the right mobile label. |

## G2 · screen targets

CSS px from top left, no Telegram insets. Recompute against safe viewport, preserve aspect. Positions are visual guides. Keep existing trimmed world hit geometry projected by Phaser and align paths, blockers, triggers and labels after resize. Avoid treating transparent square padding as a trigger.

| Center or bounds | 390×844 | 1440×900 |
|---|---|---|
| Journey / Arena image centers | (101,262) / (289,262) | (432,279) / (1008,279) |
| Art squares | 179 | 290 |
| Thalla idle center / feet anchor at 62 of 64 | (195,464) / (195,509) | (720,495) / (720,540) |
| Grass ring center, diameter 46 | (254,540) | (835,576) |
| Hint top, centered | 599 | 639 |

Use 96px hero sheet cell, nearest sampling. Use existing lighting for matte openings. Keep the center walkable and check marker against actual collision map later. Painterly edge props are placement suggestions, including a lantern that could be mistaken for a target. Review in motion before final placement.

## G3 · Vue overlay

Header inset 14 / 32, profile height 46 / 56, menu square 46 / 54. Wallet centered between controls on mobile and adjacent to profile on desktop. Battle 281×56 at (54,756) / (1127,812). See raw/cozy-390.json and raw/cozy-1440.json for full bounds. Paper #fff3d4, ink #342712, leaf #204736, amber #ffcd67, stroke #87562b 2px, radius 24px. Arial bold 15 / 18, Source Serif 4 bold 19 for battle. Wallet 12 / 16. Use live used / limit, allow expansion and localized wrapping. Route stats to profile, language and Classic to menu. Prevent control taps steering. Preserve locks, resume, focus and fallback.

Static RU sample only. No behavior, inset, live account, accessibility or novice validation inferred. Physical Telegram pending. Keep #11 and #12 open and pilot closed.
