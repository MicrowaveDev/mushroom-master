# Reproduce from mushroom-master

Use an isolated Playwright database. Regenerate in a disposable checkout to preserve accepted evidence. Both prior specs hardcode their own proof paths. The temporary copies only redirect output.

```sh
sed 's/home-field-a2/home-field-d/g' tests/game/home-field-camera.spec.js > tests/game/home-field-d-camera.spec.js
sed 's/home-field-b\/raw/home-field-d\/raw/g' tests/game/home-field-movement.spec.js > tests/game/home-field-d-move.spec.js
PLAYWRIGHT_SPEC='home-field-{controls,d-camera,d-move}.spec.js' npm run game:test:e2e
rm tests/game/home-field-d-camera.spec.js tests/game/home-field-d-move.spec.js
PLAYWRIGHT_SPEC=home-field-controls.spec.js npm run game:test:e2e
npm run game:test
npm run game:build
```

The combined run supplies regression traces and camera/movement captures. The dedicated controls rerun supersedes its first seven checks after strengthening the locked same-turn test. Every PNG has a same-name JSON sidecar from captureScreenshot. Tests use development accounts in the temporary test database. No real Arena adapter or production service was exercised.
