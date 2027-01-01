# Review local Mushroom Battles captures

Use the Mushroom root, Node 22.13+ (tested with 22.21.1), POSIX Python 3.9+
and `npm ci`. The QA runner uses Node SQLite and the configured Puppeteer Chrome.
The public `@microwavedev/app-master/compare` export is loaded on demand
from the trusted hub sibling `../app-master` at 148fc0a or later. No example
install is needed. A standalone checkout can capture and inspect latest.
If the sibling is unavailable a baseline comparison reports an error.

## Last successful capture

```sh
PLAYWRIGHT_SPEC=qa-journey.spec.js npm run game:test:e2e
npm run -s evidence:compare -- latest
npm run -s evidence:compare -- latest --review
QA_SCENES=ru-375-hero.png,en-1280-arena.png PLAYWRIGHT_SPEC=qa-journey.spec.js npm run game:test:e2e
```

The [journey matrix](../tests/game/qa-matrix.js) covers first pick, the guided
purchase, arena replay, Roots before and after contact, and resume at 375×667
and 1280×800 in RU and EN. Use release defaults with no pilot. It reads the
server bootstrap unchanged. Filter for fixture `thalla-tutorial` to distinguish
these 20 captures from the retired `thalla-no-tutorial` route. Shop offers, opponents and
animation timing can vary. A pixel change needs inspection.

Ordinary suites update the scenes they capture. QA_SCENES accepts a comma-separated
list of exact PNG basenames or full keys from the JSON listing. A basename can
select several tests. Use the key for one precise variant. Filter specs separately
with PLAYWRIGHT_SPEC. Omitted scenes stay available. The retired list covers
only the exhaustive solo-journey catalog and its supported conditions. Other
opt-in specs have no exhaustive catalog. No row is deleted by catalog checks.

The read-only window opens on Latest. Choose a scene and switch images with
the buttons. Unavailable images are disabled. Escape closes the window.
Reopen if the selected record changed. The CLI lists the key, SHA-256, run,
revision, conditions, diagnostic metadata and comparison status. A failed
comparison or missing baseline leaves latest available. Changes do not fail
game tests. Storage failures are reported separately.

Only the owner can decide to approve a specific reviewed capture. Agents must
never run the approval command for real evidence. The owner supplies the exact
key, run and hash from the same reviewed row. A stale selection is rejected.
This replaces the local comparison reference only. Final acceptance still
requires the independent [retention procedure](evidence-retention-plan.md).

```sh
npm run -s evidence:compare -- latest --approve KEY RUN SHA256
npm run -s evidence:compare -- latest --export KEY NEW_DIR
```

Export creates a new directory outside .agent, web/public and web/dist.
It writes actual.png and, when available, reference.png and diff.png.
The legacy two-ID workflow follows below.

## Capture twice

With default regression settings (unset EVIDENCE_TASK and EVIDENCE_AC),
run one command twice in sequence in this checkout. Save each printed
`Evidence: .agent/cache/runs/<id>` ID as A then B. HEAD may be the same.
For each capture record `git rev-parse HEAD`, `git -C vendor/backpack-game-core
rev-parse HEAD`, local edits, browser build, language, viewport and fixture.
Use synthetic local sessions and the configured reporters and output.

```sh
npx playwright test --config=tests/game/playwright.config.js tests/game/home-field-workshop.spec.js --grep 'H9 tutorial buy' --retries=0
npx playwright test --config=tests/game/playwright.config.js tests/game/home-field-estate.spec.js --grep 'walk to the estate and back at 348' --retries=0
npx playwright test --config=tests/game/playwright.config.js tests/game/home-field-arena.spec.js --grep 'ARENA-1 seed-0 scene' --retries=0
```

All three can share a run by passing all three spec paths with
`--grep 'H9 tutorial buy|walk to the estate and back at 348|ARENA-1 seed-0 scene'`.
The following [flow checkpoints](user-flows.md) were exercised twice at
Mushroom 5acd399fef1c4002b9b23e229691a3282be43eec and core
acbe60ef0fe1094f1b7e275418e3907d5a8a3cc7, with Russian UI, touch,
reduced motion and Chrome for Testing 146.0.7680.153.

| Exact scene selector | CSS pixels | Fixture and moment |
| --- | --- | --- |
| `selection.png` | 390×844 | H9 selection · Thalla solo tutorial, forced spore_needle and trefoil_sack. Purchased needle selected in Stock with its action menu open before Auto place. |
| `348-start.png` | 348×620 | Estate walk start · Thalla, fieldEstate enabled, 125% root font, veil gone and hero scale restored between both gates before walking. |
| `duel-375.png` | 375×667 | H10 arena duel-375 · seed-0 Thalla vs Lomie, paused page clock advanced twice to replay index 2, block 10 and loss 3, 122/125 HP. |

## Check one pair

Set A and B to the distinct 32-character lowercase hex run IDs. Substitute
the corresponding PNG basename from the table in any command.

```sh
npm run -s evidence:compare -- "$A" "$B" selection.png
npm run -s evidence:compare -- "$A" "$B" 348-start.png --review
npm run -s evidence:compare -- "$A" "$B" duel-375.png --export ./new-duel-pair
```

Each passed, closed run must have a matching manifest seal and exactly one
PNG and adjacent JSON with this basename. The selected bytes must match
their hashes. The screenshot name, required nonempty description and viewport
must agree. Duplicate retries are ambiguous. Check and offline A/B review
leave no comparison files. For an empty temporary directory during a check,
prefix npm with `NODE_DISABLE_COMPILE_CACHE=1` to suppress npm's own Node
compile cache. Close review with Escape or the window control. Export
needs a fresh directory outside .agent with an existing parent and saves
reference.png and actual.png. A diff.png is written only for changed pixels at equal dimensions.

Read the JSON summary. Exit 0 and `ok: true` concern pixel equality only.
Exit 1 reports changed pixels or image size. Exit 2 means invalid evidence
or setup. Inspect both revisions, broken image and status token counts,
horizontal overflow and scrollY. A true scrollMismatch can explain a shift
when H9 or H10 preserves scroll. Null means unknown. Schema 1 captures require matching conditions on both sides. Two legacy captures remain comparable using their original descriptions and viewports. Mixed schemas are incompatible. Record core and seed separately.
Fonts, assets, timing and compositing can affect pixels even on identical HEADs.
A difference alone cannot establish a regression.

Default successful captures use [normal 24-hour retention](evidence-retention-plan.md).
Leave disposable comparisons unpinned. For missing or expired inputs rerun
the focused command at the recorded revision with matching dependencies and
fixture, then use the new ID. Exact reproduction depends on available inputs
and rendering conditions. Preserve irreplaceable evidence under the existing
review procedure. Final acceptance requires its own independent decision.
