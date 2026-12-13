# G5a · #11

a05649e1a997d50f7e6fa2d38d557e4f16c9cd6d plus raw/product.sha256. Paths relative to raw/ except G6 relative to this folder. Each PNG has a matching JSON.

- AC1 PASS · G6 PASS, isolated APFS copy and SQLite. Checked 905 old proof hashes before and after. Removed clones. See input.log g6.log auth.log tested.log ../check.sh

- AC2 PASS · Compared with ../home-field-g6/raw/screenshots at both sizes. Side bushes previously pointed inward. Now upright, overlapping at staggered heights with light passing through. Ring and paths remain open in motion. See screenshots/{1440,390}.png audit/{390,1440}-{idle,step,5s}.png sidecars.log

- AC3 PASS · All 24 lateral draws within 0.14 rad of upright. Command hashes excluding only lateral translation, angle and image draws match base on 390, 1440, 568 with and without the dark bush. No asset, input, map or UI changes. Both reduced motion preferences, collision, redirect and HUD verified. See compare.log camera.log field.log product.sha256

- AC4 PASS · Build with existing size/import warnings, 673 unit and 19 Playwright passed. Earlier concurrent preview could not bind port 3321, reran sequentially. Final results staged under final/ before moving to raw/. Independent review in verdict.json. See build.log unit.log camera.log field.log ../handoff.md

Use first two commands from a disposable checkout. Individual steps follow. Camera produces screenshots/ and audit produces audit/ via check.sh. G7 and physical devices excluded.

```sh
bash .agent/tasks/home-field-g5a/check.sh
node .agent/tasks/home-field-g5a/compare.mjs
npm run game:start
npm run game:build
npm run game:test
PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
PLAYWRIGHT_SPEC='home-field-{audit,first,movement}.spec.js' npm run game:test:e2e
node .agent/tasks/home-field-g5a/sidecars.mjs
git diff --check
```
