# A1 · Lifecycle evidence

Development build on e2db7e6 plus the [reviewed payload](raw/reviewed.sha256). Run `npm run game:start`, sign in at http://127.0.0.1:4174 and open `/home?field=1` with a selected character. The approved red mushroom is a lifecycle fixture until A2. The public preview is unchanged.

## Checks

Run `npm run game:test`, `npm run game:build` and `PLAYWRIGHT_SPEC=home-field-lifecycle.spec.js npm run game:test:e2e` from Mushroom. The last command regenerates `raw/screenshots/lifecycle-mobile.png`, `raw/screenshots/lifecycle-desktop.png` and their JSON sidecars on this checkout. Those files are ignored by Git. The [command excerpts](raw/checks.txt) and [criterion mapping](evidence.json) travel with the handoff.

- **AC1** — Anonymous entry, classic Home and public lab request no engine. Only authenticated development opt-in loads the field. Production build has no mountField chunk.
- **AC2** — At both sizes canvas and return button pass visibility, overlap and click checks. The same canvas matches the host dimensions after rotation. Both sidecars are clean. Both screenshots show centered mushroom and reachable return.
- **AC3** — Synthetic document visibility changes stop scene updates during two animation frames and resume them on return.
- **AC4** — Each of the four viewport and renderer combinations passed three exits with real destroy events, stopped update counters, stopped loop and zero attached canvases.
- **AC5** — Delayed network response was released after leaving. Neither the detached host nor document received a canvas. A subsequent mount succeeded.
- **AC6** — Measured compressed lazy JS, ready time, 20 update intervals and three teardowns each in headless Chromium. Forced WebGL absence produced Canvas.
- **AC7** — 666 unit tests and six focused Playwright tests passed. Production build passed with existing bundle warnings.

## Measurements

Chromium emulates viewport sizes only. These measurements are development observations. They cannot certify Telegram hardware performance. Ready time starts at navigation. Teardown includes clicking the return button and waiting for Phaser destruction. The compressed chunk includes Phaser and the scene.

| Viewport | Renderer | Gzip bytes | Ready ms | Mean frame ms | Three exits ms |
|---|---|---:|---:|---:|---|
| mobile | WebGL | 317591 | 483.4 | 8.30 | 27.9, 21.9, 22.6 |
| mobile | Canvas | 317591 | 485.7 | 8.34 | 26.3, 20.7, 22.6 |
| desktop | WebGL | 317591 | 492.1 | 8.33 | 28.4, 22.5, 23.8 |
| desktop | Canvas | 317591 | 483.5 | 8.29 | 26.0, 21.9, 23.5 |

## Handoff

After independent acceptance, A2 replaces Meadow's temporary composition in `web/src/home-field/mountField.js`. Preserve the scene readiness signal, resize handling and the development-only guard. Capture fresh composition proofs and update lifecycle screenshot descriptions when the fixture changes. The classic switch is local to the current Home visit.
