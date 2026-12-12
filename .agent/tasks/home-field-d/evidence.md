# D evidence

#11 • 250a170b1cd8425dd8848a3c908086a75ffe6f19 plus raw/reviewed.sha256. See regenerate.md for exact screenshot commands and handoff.md for E1. A2 and B PASS, B supersedes A2 for the three changed runtime files.

Initial tests exposed desktop drawer clipping, delayed settings persistence and the initial onboarding redirect. Compacted the drawer, waited for language save and exercised unselected Home via history.

## AC1 PASS

HUD below the canvas, localized hero and level 4, balances 17 and 29, 3/10, run state, stats drawer, shortcut and Classic. Measured visibility and non-overlap with simulated safe insets.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/screenshots/hud-mobile.json · raw/screenshots/hud-mobile.png · raw/screenshots/hud-desktop.json · raw/screenshots/hud-desktop.png · raw/screenshots/stats-mobile.json · raw/screenshots/stats-mobile.png · raw/screenshots/stats-desktop.json · raw/screenshots/stats-desktop.png

## AC2 PASS

Enter plus field-entry calls one selected-hero mock. Pending Space and further entry are ignored. Both solo and run 42 resume tested. A real walk reaches the mock too.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/browser.txt · raw/tap-arena.json · raw/mouse-arena.json · raw/screenshots/mobile-1.json · raw/screenshots/mobile-1.png · raw/screenshots/mobile-2.json · raw/screenshots/mobile-2.png · raw/screenshots/mobile-3.json · raw/screenshots/mobile-3.png

## AC3 PASS

Stale hero ignored. Null selection via Home history opens and focuses classic roster from gate and shortcut.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md

## AC4 PASS

Cap at 10/10, simultaneous Enter and entry, repeated entry, explanation with zero actions. Classic resume remains enabled for active run.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/screenshots/locked-active.json · raw/screenshots/locked-active.png · raw/screenshots/locked-new.json · raw/screenshots/locked-new.png

## AC5 PASS

Rejected promise displays localized retry. Second invocation succeeds for start and resume.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md

## AC6 PASS

Journey uses no API after locale save. Native dialog, Telegram Back visibility, stack order, Escape and cleanup checked.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/screenshots/journey-mobile.json · raw/screenshots/journey-mobile.png · raw/screenshots/journey-desktop.json · raw/screenshots/journey-desktop.png

## AC7 PASS

RU to EN after keyboard movement keeps same canvas and foot coordinates. Localized hero, allowance, stats, CTA, Journey.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/screenshots/journey-mobile.json · raw/screenshots/journey-mobile.png · raw/screenshots/journey-desktop.json · raw/screenshots/journey-desktop.png

## AC8 PASS

670 unit checks, build, 12 camera/movement regressions and 7 controls checks. Physical Telegram and real gameplay services excluded. Build reports existing bundle-size and dynamic import warnings.

raw/controls.txt · tests/game/home-field-controls.spec.js · regenerate.md · raw/browser.txt · raw/tap-arena.json · raw/mouse-arena.json · raw/unit.txt · raw/build.txt · handoff.md · raw/screenshots/desktop-1.json · raw/screenshots/desktop-1.png · raw/screenshots/desktop-2.json · raw/screenshots/desktop-2.png · raw/screenshots/desktop-3.json · raw/screenshots/desktop-3.png · raw/screenshots/debug-laptop.json · raw/screenshots/debug-laptop.png

## Commands

`PLAYWRIGHT_SPEC='home-field-{controls,d-camera,d-move}.spec.js' npm run game:test:e2e`

`PLAYWRIGHT_SPEC=home-field-controls.spec.js npm run game:test:e2e`

`npm run game:test`

`npm run game:build`
