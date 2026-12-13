# G4 · #11 · local checks

f4ae376e590d4658cb571ae5eb00584d4b5a9880 plus raw/reviewed.sha256. Proof relative to raw/.

- AC1 PASS · G1–3 PASS and F availableQA PASS. Verified 550 prior artifact hashes before and after. Local auth, Thalla draft digest, keyboard Journey, Classic and teardown. Temporary clones removed. See input.log g1.log g2.log g3.log f-recheck.log auth.log

- AC2 PASS · Real touch emulation and mouse RU/EN copy, live locale, passive status, CSS pulse and system or player reduced motion. Russian captures include arrival fade. See first.log first/{mobile,desktop}-{ru,en}.{json,png} screenshots/{390,1440}.{json,png}

- AC3 PASS · Measured play rectangle, clear path from spawn, canvas hit, full visibility, non-overlap, rotation and Telegram insets. Inspected both sizes after sidecar checks. See camera.log screenshots/{390,1440,320-short,480,short-insets,insets}.{json,png} sidecars.log

- AC4 PASS · No automatic step or Arena. HUD key and boundary collision preserve hint. First click or tap through ring reaches target. Arrow and reduced-motion teleport count. The small tap ripple in step frames belongs to the existing Phaser effect. See first.log controls.log field.log first/{mobile,desktop}-{en,step,end}.{json,png}

- AC5 PASS · Return and two local accounts with the same hero, separate history. Empty selection shows neither cue. Classic, recovery and run behavior retained. See first.log controls.log field.log

- AC6 PASS · Build passed with existing chunk size and ArtifactGridBoard warnings. Unit 673/673 on fresh retry after one unrelated Req 4-T failure. Targeted Playwright 2+8+4+52. Requirements, flow and test coverage updated. Review decision in verdict.json. See build.log initial-unit.log unit.log camera.log controls.log first.log field.log product.sha256 tested.log ../problems.md ../handoff.md

Reproduce in a disposable checkout with the first command. Other commands show individual steps inside isolation. Screenshots from camera, controls and first specs have matching JSON. The second clone resumed at game:test after the initial unit failure. No physical device, novice study, full G7 run or release.

```sh

bash .agent/tasks/home-field-g4/check.sh

npm run game:build

npm run game:start

npm run game:test

PLAYWRIGHT_SPEC='home-field-camera.spec.js' npm run game:test:e2e

PLAYWRIGHT_SPEC='home-field-controls.spec.js' npm run game:test:e2e

PLAYWRIGHT_SPEC='home-field-first.spec.js' npm run game:test:e2e

PLAYWRIGHT_SPEC='home-field-{effects,thalla,movement,lifecycle,playable,recovery}.spec.js' npm run game:test:e2e

node .agent/tasks/home-field-g4/sidecars.mjs

git diff --check

```
