# Reproduction from mushroom-master
Use a disposable checkout with the reviewed files. The prior specs write into their own proof folders. Run sequentially. The test wrapper uses its own ports, tmp/playwright-e2e-<backendPort>.sqlite and a home-field-test bundle. No dev or production DB resets.

```sh
PLAYWRIGHT_SPEC='home-field-{camera,movement,controls,lifecycle}.spec.js' npm run game:test:e2e
PLAYWRIGHT_SPEC=home-field-playable.spec.js npm run game:test:e2e
npm run game:test
npm run game:build
```
The second command regenerates all eight E1 screenshots, JSON sidecars and mobile/desktop run traces. Each test resets only the isolated backend. UI login uses the default seeded dev account with tutorial disabled. The sole synthetic response in E1 is the first HTTP 409 in the retry test. Clean, walk, resume and return use the real local server. An initial launch during teardown encountered a busy port. The successful test runs used separate servers sequentially.
