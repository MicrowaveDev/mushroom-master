# E1 · d8839611aa34c0e0353033645c63b2eb6dd331f8 + raw/reviewed.sha256

See regenerate.md for commands.

## AC1 · PASS

Local session login and walk from spawn. Each size made one solo start for Thalla.

tests/game/home-field-playable.spec.js · raw/playable.txt · raw/mobile.json · raw/desktop.json

## AC2 · PASS

Browser Back, Home reload, shortcut and prep retain the same run ID and field query. No second start.

tests/game/home-field-playable.spec.js · raw/playable.txt · raw/mobile.json · raw/desktop.json

## AC3 · PASS

Delayed HTTP 409 on shortcut, disabled button and Enter while pending. Retry alone starts real prep.

tests/game/home-field-playable.spec.js · raw/playable.txt · web/src/composables/useGameRun.js

## AC4 · PASS

One abandon per ID. Home fetches bootstrap with no active runs, Thalla, 0 mycelium, 0 spores, 1 / 10 and spawn (896,760).

tests/game/home-field-playable.spec.js · raw/playable.txt · raw/mobile.json · raw/desktop.json

## AC5 · PASS

Classic switch during movement, replayed stale entry and Journey dialog. Zero run mutations.

tests/game/home-field-playable.spec.js · raw/playable.txt

## AC6 · PASS

Public preview Arena click produces no run. Classic and anonymous lifecycle tests pass. Production build has no mountField chunk.

tests/game/home-field-playable.spec.js · raw/playable.txt · raw/regression.txt · raw/build.txt

## AC7 · PASS

390 × 844 touch and 1440 × 900 mouse. Reachable non-overlapping controls. Capture command PLAYWRIGHT_SPEC=home-field-playable.spec.js npm run game:test:e2e

tests/game/home-field-playable.spec.js · raw/playable.txt · raw/screenshots/desktop-clean.json · raw/screenshots/desktop-clean.png · raw/screenshots/desktop-resume.json · raw/screenshots/desktop-resume.png · raw/screenshots/desktop-return.json · raw/screenshots/desktop-return.png · raw/screenshots/desktop-walk.json · raw/screenshots/desktop-walk.png · raw/screenshots/mobile-clean.json · raw/screenshots/mobile-clean.png · raw/screenshots/mobile-resume.json · raw/screenshots/mobile-resume.png · raw/screenshots/mobile-return.json · raw/screenshots/mobile-return.png · raw/screenshots/mobile-walk.json · raw/screenshots/mobile-walk.png

## AC8 · PASS

670 unit, 25 field regressions, 4 integration checks and production build passed. Existing bundle warnings. No physical device checks.

raw/unit.txt · raw/regression.txt · raw/playable.txt · raw/build.txt · raw/inputs.json · handoff.md
