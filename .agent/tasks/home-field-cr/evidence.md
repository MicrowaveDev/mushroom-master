# CR · #11 · 781e70e380ec0174e9b0754512e5419d8b50c942

Reviewed manifest raw/reviewed.sha256 · e69a8d6087bfc09e8151cacceda37f4ea367916eb9d60b2a550a4914c21c1111

## AC1 · PASS

Every hero requires inspection, ordered attachment and a written record of path, SHA-256 and visible anchors. The CLI reads the portrait hash and stops on missing files. Visual inspection and review remain human or agent checks.

raw/queue.txt, raw/prompt.txt, raw/game-test.txt

## AC2 · PASS

Opened web/public/portraits/thalla/default.png with view_image. Bronze adult elf with short white hair, golden eyes, long pointed ears, white shoulder fans, light garment and dark waist. Queue prompt preserves these features. See AC5 amendment.

raw/inputs.sha256, raw/queue.txt, raw/prompt.txt

## AC3 · PASS

Reviewer checks the attachment and mobile likeness. Compared sourceGate and all six excluded source/candidate pairs to 781e70e. Local generation remains authorized, paid generation disabled and human promotion approval required.

raw/gates.txt, raw/queue.txt, raw/game-test.txt

## AC4 · PASS

671/671 passed on repeat. Earlier Req 4-T shop refresh assertion failed once and passed in isolation. No shop edits. Build passed with a chunk-size warning. Test transcript lists test names and outcomes only. No UI or art changes, so no Playwright, generation or candidate acceptance. Ledger reserved for coordinator.

raw/first-failure.txt, raw/shop-recheck.txt, raw/game-test.txt, raw/build.txt, raw/scripts.txt, raw/reviewed.sha256

## AC5 · PASS

Opened the optional June 26 sheet with view_image. Only its large compact proportions and drawing style may follow the mandatory portrait. Exclude headwear, face, trim and detached marks. Compare 76–92 CSS px visible concept heights independently of the 52px marker and 64px frames.

raw/inputs.sha256, raw/queue.txt, raw/prompt.txt, raw/game-test.txt

## Checks from mushroom-master

```sh
npm run game:home-field:generation-queue -- --id=thalla-stage1-chibi-proof
npm run game:home-field:next -- --preset=chibi-proof
shasum -a 256 web/public/portraits/thalla/default.png docs/reference/home-field/chibi-thalla-previous-best-2026-06-26-state-sheet.png
npm run scripts:docs:check
npm run game:test
npm run game:build
git diff --check
shasum -a 256 -c .agent/tasks/home-field-cr/raw/reviewed.sha256
```
