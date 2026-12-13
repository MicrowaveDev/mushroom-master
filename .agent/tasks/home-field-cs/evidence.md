# CS · #11 · 0f68095d6381a5790eccf1615866d1bec54d2ec0

Reviewed manifest raw/reviewed.sha256 24e9a9372dd3a37d1db734bfadb5c74dd0ceb0f4b3ecda5c786c49746ca8396e

AC1 PASS · CR PASS verified before changes. Opened five boards/cutouts and game portraits at review scale. A neutral stance, B selected lantern and swept fringe, C smile and wave. Five byte-identical PNGs. raw/prerequisites.txt, raw/inputs.sha256, raw/gates.txt

AC2 PASS · §11, scale, style and current guides cover field-only style, accessory-free width, visible height vs frame, B movement. No runtime flow change. raw/prompt.txt, raw/queue.txt

AC3 PASS · Both CLIs render style.chibiFit and portrait-specific identity. Six final prompt checks including color. Historical records retained. raw/prompt.txt, raw/queue.json, raw/targeted.txt

AC4 PASS · Ordered pair checked with both hashes. Missing and substituted inputs fail. Thalla B only, others A. SourceGate and 13 exclusions unchanged. Paid calls disabled. Human approval outstanding. raw/queue.txt, raw/gates.txt, raw/lomie.txt, raw/axilin.txt, raw/kirt.txt, raw/morga.txt, raw/dalamar.txt, raw/targeted.txt

AC5 PASS · 672/672 full suite. Final planning-only output and guide adjustments covered by 27/27 targeted checks and build. Vite chunk size warning. No UI, e2e or generation per scope. Independent assessment in verdict.json. raw/game-test.txt, raw/build.txt, raw/targeted.txt, raw/verified.txt

- `npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof`
- `npm run -s game:home-field:generation-queue -- --json`
- `npm run game:home-field:next -- --preset=chibi-proof`
- `npm run game:home-field:next -- --type=character --id=<hero> --include-existing --ignore-review-gate`
- `node --test --test-name-pattern='11-C|generation queue|chibi proof|sourcePath rule|sourceGate|field-context grass' tests/game/home-field-pipeline.test.js`
- `npm run game:test`
- `npm run game:build`
- `git diff --check`
- `shasum -a 256 -c .agent/tasks/home-field-cs/raw/reviewed.sha256`

Final manifest full rerun · raw/final-game-test.txt · 672/672 PASS.
