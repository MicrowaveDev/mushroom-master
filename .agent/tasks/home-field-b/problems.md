# Issues found during author verification

- AC7 · FAIL on initial game:test. Run npm run game:test with unconditional walkBounds checks. Three home-field-pipeline asset tests expected valid isolated 256px fixtures but got missing gate and bounds errors. In app/shared/home-field/home-field-validator.js scope navigation checks to maps with objects, hotspots or walkBounds. Keep the negative mutations on the actual map.
- AC6 · FAIL on initial rotation extension. Run the phone edges test in tests/game/home-field-movement.spec.js. At rotation the postupdate probe compared previous buffer coordinates against new stage dimensions before ResizeObserver. Require the full canvas to fit immediately via web/src/home-field/field.css and check the player against its own buffer and the canvas against the live stage each frame.

Final regression status is recorded in evidence.json and raw/checks.txt.

- AC5 · CHANGES from review_b on b9615d2a1a3b91a23f78a9434a663ced8fadcd093750270caef433950829d395. AC1–4 and AC6–7 passed. P2 in web/src/home-field/navigation/walk.js, former lines 42–59. Walk from (1091,565) to (1131,605) at 33 ms per frame. Endpoints missed the Arena corner between (1092,566) and (1094,568), producing zero entries instead of one. Sweep the traveled segment against unpadded triggers, keep occupancy for dwell and test 8, 16, 33 and 1000 ms.

- AC7 · Flaky first-frame probe during recheck. Keyboard Journey could access frames.at(-1).x before Phaser posted its first frame. Wait for a recorded spawn frame before issuing any input in tests/game/home-field-movement.spec.js. Require a clean rerun.
