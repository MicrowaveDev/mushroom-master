# AC6 · unrelated shop check on first run
Reproduce via npm run game:test under check.sh isolation. In raw/initial-unit.log, 672/673 passed. Req 4-T at tests/game/round-resolution.test.js:962 expected a level-five Thalla item in the first shop offer and found none. No edits to server or shop behavior. Recheck the full unit suite on a new SQLite clone before field regressions and keep both logs. If it recurs, investigate the offer seed and level setup separately from first movement.

Recheck passed 673/673 including case 365 in raw/unit.log with identical product files (raw/product.sha256, raw/tested.log). Cause of the initial failure remains unconfirmed.
