# E2a-dev · e4c5824fb50190ba4380ae293328ab3f30364ce3 + raw/reviewed.sha256

Run from mushroom-master. Last two commands regenerate isolated regression captures and Thalla screenshots with same-name JSON sidecars respectively.

```sh
npm run game:build
python3 .agent/tasks/home-field-e2a-dev/exclusion.py
npm run game:test
bash .agent/tasks/home-field-e2a-dev/regress.sh
PLAYWRIGHT_SPEC=home-field-thalla.spec.js npm run game:test:e2e
```

## AC1 · PASS

A1/A2/B/D/E1 PASS. C blocked. Sheet 3 exact hash, selected Thalla preload behind existing authenticated lazy import. No bytes or reference in 678 dist and 674 public files.

raw/inputs.json · raw/exclusion.txt · raw/build.txt · raw/regression.txt

## AC2 · PASS

Facing follows movement. Both idle columns, all six right walk columns, reverse, stop and restart, four rows observed.

raw/thalla.txt · raw/mobile.json · raw/desktop.json · raw/screenshots/mobile-idle.png · raw/screenshots/mobile-walk.png · raw/screenshots/mobile-reverse.png · raw/screenshots/mobile-stop.png · raw/screenshots/desktop-idle.png · raw/screenshots/desktop-walk.png · raw/screenshots/desktop-reverse.png · raw/screenshots/desktop-stop.png

## AC3 · PASS

110 mobile and 121 desktop postupdate samples. Nominal 79.63 and 80 CSS px, foot baseline 62, shadow behind. A2/B/D/E1 geometry and reachability passed.

raw/regression.txt · raw/mobile.json · raw/desktop.json · raw/screenshots/mobile-idle.png · raw/screenshots/mobile-walk.png · raw/screenshots/mobile-reverse.png · raw/screenshots/mobile-stop.png · raw/screenshots/desktop-idle.png · raw/screenshots/desktop-walk.png · raw/screenshots/desktop-reverse.png · raw/screenshots/desktop-stop.png

## AC4 · PASS

Switch via Classic during Arena travel removes draft texture and target. Zero stale starts. One real start then resume same run per size.

raw/thalla.txt · raw/regression.txt · raw/regression/playable/mobile.json · raw/regression/playable/desktop.json

## AC5 · PASS

System and bootstrap preferences independently retain still pose and consume path in one update.

raw/thalla.txt

## AC6 · PASS

30 isolated lifecycle/camera/movement/controls/playable/public-preview tests plus 5 sprite tests, 672 unit tests and production build passed. Existing Vite chunk and import warnings. Candidate art tooling and physical devices outside scope.

raw/unit.txt · raw/build.txt · raw/regression.txt · raw/thalla.txt
