# Reaction motion · #18

Mushroom base 747c85be, unchanged core acbe60e. See the [plan](../../../docs/battle-reactions-motion-plan.md) and tests/game/battle-reactions.spec.js. Run from the Mushroom root. Raw captures are local ignored files.

## Reproduction

```sh
npm run game:build
npm run game:test
npm run game:test:screens
BATTLE_REACTIONS=1 VITE_REPLAY_AUTOPLAY_MS=1200 VITE_REPLAY_AUTOPLAY_FAST_MS=600 npx playwright test -c tests/game/playwright.config.js battle-reactions.spec.js --retries=0 --reporter=line -g motion-
BATTLE_REACTIONS=1 PLAYWRIGHT_SPEC=battle-reactions.spec.js npm run game:test:e2e
BATTLE_REACTIONS=0 PLAYWRIGHT_SPEC=battle-reactions.spec.js npm run game:test:e2e
```

- M1 and M4. The production tempo command produced 36 frames under ../reactions/raw. See motion-attack-320-x2-wind.png, motion-attack-320-x2-contact.png and motion-dodge-375-x1-hop.png. Deterministic simulated hits with a browser-local Ready response verify wind-up, release, contact at 40%, hold at contact +50 ms, bounce and return. No horizontal overflow, broken images, raw status tokens or extra vertical scrolling in the frame metadata.
- M2 and M3. The same run checks two aligned, non-intercepting pulses per step, third press, delayed and lost answer, timeout and late settlement. See ../reactions/raw/motion-attack-375-x1-step.png and motion-attack-375-x1-waiting.png. Tests in tests/web/reaction-recovery.test.js cover leaving and retrying.
- M5. Gold light, mint trail and reduced motion checked in raw/tempo.log, with the contact and hop frames above. Skipping and portrait fallback retain ordinary or static feedback.
- V1 and V2. All 17 motion cases passed. The five quick server-backed cases and one disabled case passed. See raw/tempo.log, fast.log and off.log. Additional real local server recordings at 375×667 with 310 ms added response delay are raw/attack.webm and raw/dodge.webm. Their measurements are in raw/movement.txt. The harness is archived in raw/capture-motion.spec.js for use in a throwaway checkout under tests/game with MOVIE_DIR set and production tempo.
- V3. Production build, 813 game tests and 3 screenshot tests passed. See raw/build.log, unit.log and screens.log. Before the final contact hold and pulse adjustments, 50 adjacent cases passed in raw/adjacent.log with PLAYWRIGHT_SPEC='{home-field-arena,round-motion,corven-replay,solo-run,challenge-run,battle-reactions}.spec.js' npm run game:test:e2e. No full browser sweep, device performance claim or live pilot.
