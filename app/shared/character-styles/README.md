# Game character art

Open the profile using the game ID and compare it with the current game portrait.

| Hero | Profile | Portrait |
| --- | --- | --- |
| Тхалла | [thalla](thalla.json) | [Game portrait](../../../web/public/portraits/thalla/default.png) |
| Ломиэ | [lomie](lomie.json) | [Game portrait](../../../web/public/portraits/lomie/default.png) |
| Аксилин | [axilin](axilin.json) | [Game portrait](../../../web/public/portraits/axilin/default.png) |
| Кирт | [kirt](kirt.json) | [Game portrait](../../../web/public/portraits/kirt/default.png) |
| Морра | [morra](morra.json) · [Owner brief](../../../docs/characters/morra.md) | [Game portrait](../../../web/public/portraits/morra/default.png) |
| Даламар | [dalamar](dalamar.json) | [Game portrait](../../../web/public/portraits/dalamar/default.png) |
| Корвен · Library | [corven](corven.json) · [Owner brief](../../../docs/characters/corven.md) · [Original](../../../docs/characters/corven-reference.png) · [Current palette and poses](../../../docs/characters/corven-poses.png) · [Selected graphic chibi](../../../docs/reference/home-field/corven/graphic.png) · [Cloak cut and wear](../../../docs/reference/home-field/corven/dry-leaves.png) | [Library portrait](../../../web/public/portraits/corven/default.png) |

- [Default pose roles](../../../docs/arena-plan.md#pose-map) are assigned by review. Use the portrait and profile for identity. Ask the owner about genuine changes to the design, not about gestures.
- `identity` describes the game character’s visible features. Record owner corrections here and keep the [design requirements](../../../docs/design-requirements.md) consistent. Preserve differences between the game portrait and lore where the field contract calls for them.
- `chibi` describes how to simplify or animate that character. General proportions and rendering rules live in [the common style](../home-field/home-field-style-anchor.json).
- Keep distinctive pattern landmarks in `identity` and pose instructions in `chibi`. Link each available visual reference here, including [Lomië’s default cap](../../../docs/reference/home-field/lomie-cap.png). Review each skin separately under design §10-E.
- Both the planning brief and the queue’s portrait prompt combine these fields. Keep scheduling, output format and approval constraints in [the prompt registry](../home-field/home-field-prompts.json). A style update leaves approval state unchanged.

Inspect a brief with `npm run game:home-field:next -- --type=character --id=lomie --include-existing --ignore-review-gate`. For display assets follow the [preview checks](../../../docs/home-field-chibi-style-reference.md#local-preview-quality).
