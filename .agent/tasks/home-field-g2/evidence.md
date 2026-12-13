# G2 · #11 · local proof

Base 012467115efc8e35662e7b855c7cff19bb9375d1 plus raw/reviewed.sha256. Paths below relative to raw/.

- AC1 PASS · G1 PASS, F availableQA PASS, 26 + 265 checksums unchanged. Authenticated dev entry, Journey, Escape, Classic and teardown passed. See input.log, g1.log, f-recheck.log, auth.log
- AC2 PASS · Canvas equals viewport. Square terrain at all four corners. Walk span above 58% of play height. No page overflow. See camera.log, screenshots/{390,1440}.{json,png}, sidecars.log
- AC3 PASS · Rotation, safe controls, labels, RU to EN, same-total inset swap and 710px Telegram viewport. Same canvas. See camera.log, screenshots/{320,320-short,480,568,short-insets,844,900,insets}.{json,png}
- AC4 PASS · Both gates via touch, drag, mouse and keys. Sweep, redirect, dwell and edge rotation passed. Sprite, shadow and sprout share projected depth. See geometry.log, motion/{redirect,bounds,tap-arena,mouse-arena}.json, motion/screenshots, e2a/*behind*, field.log
- AC5 PASS · Controls, stats, locale, Telegram Back mock, locks, deduplication, actual solo, resume, return, switch, both reduced preferences and recovery passed. See field.log, d/, e1/, e2a/, ../handoff.md
- AC6 PASS · 673 unit, 2 camera and 59 targeted Playwright checks passed. Public build passed with chunk size and ArtifactGridBoard import warnings. Requirements 15-B and user flows updated. See unit.log, build.log, field.log, camera.log, ../handoff.md, reviewed.sha256

Reproduce from mushroom-master in a disposable evidence checkout. The wrapper runs game:build, G1 smoke via game:start, camera, game:test and seven related specs via game:test:e2e. It copies screenshots and JSON together.

```sh
PLAYWRIGHT_TEST_BACKEND_PORT=3347 PLAYWRIGHT_TEST_FRONTEND_PORT=4399 bash .agent/tasks/home-field-g2/check.sh
node .agent/tasks/home-field-g2/geometry.mjs
```

Earlier iterations exposed stale stable-height sizing, the off-lane sprout path and early reversal. Fixed and retested. A parallel rebuild disrupted a preliminary unit run and a port collision prevented a preliminary camera launch. The final script serializes commands and used dedicated ports. 47 screenshot sidecars checked. Full suite and performance deferred to G7, devices and #12 separate. No public rollout.
