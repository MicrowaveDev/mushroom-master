# Supported Scripts

Run commands from the repository root. This is the supported command surface;
files under `app/scripts/lib/` are implementation modules, not standalone tools.
Reusable PNG, provenance, command-manifest, and suite-runner engines come from
the package subpaths under `@microwavedev/backpack-game-core/tooling/*`; this
directory retains product paths, catalogs, suite maps, browser dependencies,
output policy, and public npm aliases.
The machine-readable classification is in
[`command-manifest.json`](./command-manifest.json), and
`npm run scripts:docs:check` keeps it aligned with `package.json`.

Shared tooling routes are cataloged in
[`vendor/backpack-game-core/docs/tooling-routing.md`](../../vendor/backpack-game-core/docs/tooling-routing.md).
The local npm alias is the public interface. For example,
`scripts:docs:check` delegates to the core CLI with `--repo-root .`; do not run
files from the nested core checkout directly. Product-configured image,
workflow, database, and deployment commands remain local wrappers around core
libraries where appropriate.

<!-- command-family:content-assets -->
## Store Character Assets

`npm run game:assets:publish:geesome` publishes the current files under
`web/public/portraits`, reads every immutable CID back, verifies SHA-256, and
writes `app/shared/geesome-character-assets.json`. It requires `GEESOME_URL`
and `GEESOME_API_KEY`. `npm run game:assets:hydrate` restores the committed
runtime entries through `.cache/game-assets/geesome`; set
`MUSHROOM_MASTER_ASSET_OFFLINE=true` to require a warm verified cache.

The commands use `@microwavedev/backpack-game-core/tooling/geesome-assets`.
Mushroom owns only its portrait catalog, remote namespace, paths, credentials,
and the decision to remove tracked binaries. Do not remove portrait files until
an authenticated publication and clean-cache build have both passed.

## Directory Layout

The folders describe implementation responsibility, while npm command names
remain organized by product domain. Use npm aliases for normal work rather than
invoking a file because of the folder it occupies.

| Directory | Contains | Direct invocation |
| --- | --- | --- |
| `checks/` | Validation, provenance, preflight, audits, and release gates | Through npm aliases |
| `generation/` | Prompt selection, bitmap production, normalization, and review-sheet generation | Through npm aliases |
| `workflows/` | Queue-owned and multi-stage Home Field transitions | Only through queue output or npm aliases |
| `operations/` | Database, wallet, support, season-admin, deployment, and operator tools | npm aliases; deployment shell entry points are documented below |
| `runners/` | Development servers, Playwright suites, and candidate previews | Through npm aliases |
| `lib/` | Shared implementation modules and sheet helpers | Never |

Only this README and `command-manifest.json` belong at the `app/scripts/` root.
New executable scripts must enter one of the five entry-point directories and be
exposed through `package.json` when they are public. Cross-cutting helpers belong
in `lib/`, not beside entry points.

Mutation labels used below are **none**, **temporary output**, **candidate files**,
**production files**, **database**, and **runtime**. Commands with database or
production-file effects should be run only after reading their `--help` output or
the linked workflow documentation.

## Quick Decision Guide

| Situation | Start with | Expected output | Follow with |
| --- | --- | --- | --- |
| Find the next image work | `next` or the Home Field `generation-queue` | Prompt/queue text; no files | The exact printed producer command |
| Turn approved raw sources into bitmaps | `produce` | Candidate or app-facing PNGs | Domain `validate` and review sheets |
| Check mechanical or release readiness | `validate` or `release-check` | PASS/FAIL report | Fix failures before provenance or promotion |
| Review a group visually | `sheet` or `preview` | Ignored review images/manifests | Record a human verdict |
| Bind approved files to metadata | `provenance:generate` | Committed metadata | `provenance:check` |

For Home Field chibis, always start with `generation-queue`; copied historical
command sequences are not authoritative. `next -- --preset=chibi-proof` is a
queue-owned prompt renderer, not an independent launcher.

## Prerequisites And Stops

- Use the repository Node version and install dependencies with `npm install`.
- Image producers expect raw PNGs at the paths printed by their `next` command.
- Playwright commands require installed browser dependencies. Debug mode changes
  logs only; it does not approve screenshot changes.
- Wallet, support, season-admin, and deployment commands may require database,
  provider, Telegram, or host environment variables. Read `--help`; never infer a
  secret file or place credentials in command history.
- A dry run or read-only audit is not permission to run its write mode. Database
  and infrastructure commands stop on missing confirmation, invalid environment,
  failed preflight, or failed health checks.
- Image commands stop on missing source, invalid dimensions, provenance mismatch,
  rejected review, or queue source gate. Mechanical PASS is not visual approval.

<!-- command-family:game-runtime -->
## Develop And Build The Game

| Task | Command | Mutation |
| --- | --- | --- |
| Start backend and frontend development servers | `npm run game:start` | runtime |
| Start only the backend | `npm run game:start:backend` | runtime |
| Build the web application | `npm run game:build` | temporary output |
| Build the isolated Home Field pilot with Thalla B sheet 3 and validate its MultiAtlas | `npm run game:build -- --mode closed-pilot` | `tmp/closed-pilot/dist` only |
| Recheck the closed build including the approved hero | `npm run game:home-field:validate -- --production --closed-pilot` | none |
| Check the core submodule and fusion catalog | `npm run game:core:check`; `npm run game:fusions:check` | none |
| Generate the social preview | `npm run game:social-preview` | production files |

<!-- command-family:artifact-images -->
## Produce Artifact Images

Artifact image production starts with a prompt queue and produces supplied image
sources. There is no procedural placeholder-to-production generator.

```bash
npm run game:artifacts:next
npm run game:artifacts:produce -- --fit <artifact-id> [<artifact-id> ...]
npm run game:artifacts:release-check
```

Use `game:artifacts:sheet` and `game:artifacts:thumbnail-review` for review,
`game:artifacts:validate` for coverage, and the `provenance:generate` then
`provenance:check` pair after approved source changes. The producer stages separate candidates. Pass a review file for the exact accepted PNGs as described in the [artifact workflow](../../docs/artifact-bitmap-todolist.md).

<!-- command-family:season -->
## Operate Seasons

Use `npm run game:season:next` to select image work, then the `sheet`,
`provenance:generate`, `provenance:check`, and `validate` commands for review and
release gates. `recalculate`, `archive`, and related commands can mutate season or
database state; `inspect` and `analytics` are read-only diagnostics. Read
[`season-ranking.md`](../../docs/season-ranking.md) before administrative changes.

<!-- command-family:home-field -->
## Produce Home Field Images

### Check a local character preview

Run `npm run game:home-field:validate -- --preview-thalla` for the selected local sheet or `npm run game:home-field:validate -- --preview-thalla=path/to/copy.png` for the actual sketch file. This standalone read-only check prints JSON and fails on a missing file, a different hash or invalid frame geometry. See [local preview quality](../../docs/home-field-chibi-style-reference.md#local-preview-quality). It never promotes files to the pilot.

### Chibi Proofs

The production queue is the sole launcher and workflow authority:

```bash
npm run game:home-field:generation-queue
```

Run only the commands and prompt renderer printed by that queue. The lower-level
preflight, source claim/stage, split, recovery, file verification, palette audit,
candidate evidence, and verdict commands are safety stages used by queue output;
do not compose a separate chibi workflow from them. See
[`RUN_CHIBI_PROOF_PROMPT.md`](../shared/home-field/RUN_CHIBI_PROOF_PROMPT.md).

### Playable Forest Edge

```bash
npm run game:home-field:preview -- --scope=forest-edge
npm run game:home-field:preview -- --scope=forest-edge --check
```

Open the first command in a graphical session with Puppeteer's installed
Chromium. It opens the game's `/home` in a dedicated Playwright tab at 390 × 844,
using Phaser Canvas with WebGL disabled. The tab supplies the local art and
session. Opening the URL separately will lose both. Tap either wooden sign
or its arch. Journey shows “Soon” and Arena enters solo preparation. Tap grass
or use arrows to walk freely. The eastern trail bends down to the original
lantern site in yard A. Moving a furnishing leaves the trail in place. Tap
the house to open Journal or use Decorate to edit. Close the tab to exit.

`--check` runs headlessly. It checks RU/EN, rotation, 125% text, motion
preferences, both entrances, Journal, the editor, the walk back and solo
start/resume. Prior starts do not lock the entrance.
Each run prints a fresh directory under
`.agent/cache/runs/<id>/raw/forest-edge/`. It contains `start.png`, screenshot diagnostics
and `manifest.json` with the Git revision, placements, Phaser frame geometry
and hashes of all 12 local PNG responses. Checks also save viewport captures,
`yard.png`, `editor.png`, `return.png` and `daily-limit.png`. Missing or
changed local art stops the command before launch.
Restore the file named in the error with its recorded SHA-256 and retry.
The [FIELD plan](../../docs/home-base-plan.md#field--единая-примерка-поляны)
identifies Thalla C, grass C1, the six trees and the four yard objects.

Keep loopback ports 23814 and 23914 free. The runner uses a new SQLite file
per run, test-only inventory and no purchases. The `home-field-test` build
goes to `tmp/playwright-23914/dist`. Normal Express startup may sync portraits
from `web/public` to `web/dist`, refresh its social preview or rebuild a stale
`web/dist`. Local art stays in the Playwright tab. The layout lab scopes below
and the historical `--scope=combined --estate` fixture remain separate.

### Terrain, Objects, And Families

```bash
npm run game:home-field:next -- --preset=terrain-production
npm run game:home-field:produce -- --scope=terrain --candidate
npm run game:home-field:produce -- --scope=objects --candidate
npm run game:home-field:produce-family -- --family=grass --candidate
npm run game:home-field:produce-family -- --family=path --candidate
npm run game:home-field:preview -- --scope=combined
# Isolated estate fixture after ART-0 setup (.agent/tasks/art-0/evidence.md)
PLAYWRIGHT_TEST_BACKEND_PORT=23805 PLAYWRIGHT_TEST_FRONTEND_PORT=23905 npm run game:home-field:preview -- --scope=combined --estate
```

`placeholder-tiles` writes visibly marked, non-production files only under
`.agent/home-field-workspace/raw`. Review helpers (`sheet`, `alpha-sheet`,
`mobile-readability-sheet`, `grass-family-sheet`, `adjacency`, and
`candidate-evidence`) write temporary evidence. The five raster review sheets
use the shared core raster engine and atomically write sibling manifests with
output/input hashes plus `manifestSha256`; Mushroom still owns their layouts,
asset selection, colors, and approval policy. Validate readiness with:

Timestamped producer, family, candidate, palette, staging, claim, and archive
manifests are also immutable self-hashed evidence. Verdicts and provenance
invalidation records remain mutable product state, but are written atomically.
Core owns neutral alpha fitting, color/edge transforms, palette/components
analysis, and synchronous command execution; source selection, thresholds,
procedural art, and workflow semantics stay here.

```bash
npm run game:home-field:validate -- --profile=minimal-production
npm run game:home-field:validate -- --profile=full-registry-production
npm run game:home-field:validate -- --status
```

The temporary `game:home-field:status` alias maps to the last command and is due
for removal after 2026-07-27. See the
[`Home Field workflow`](../../docs/home-field-agent-flow.md).

## Compatibility Aliases

| Alias | Replacement | Remove after |
| --- | --- | --- |
| `game:home-field:status` | `game:home-field:validate -- --status` | 2026-07-27 |

<!-- command-family:wallet-support -->
## Wallet And Support Operations

`game:wallet:audit` and `game:wallet:ops-check` are verification entry points.
`reconcile`, `expire-intents`, `import-settlement`, and `support:money-action`
can mutate financial records; use their dry-run or confirmation controls first.
`support:money-lookup` is the read-only support path. The command `--help` output
is the source of truth for provider inputs and confirmation flags.

<!-- command-family:simulation -->
## Run Diagnostics

`npm run game:gacha:simulate` is a read-only probability simulation.

<!-- command-family:tests -->
## Test

```bash
npm run game:test
npm run game:test:e2e
npm run game:test:screens
npm run game:test:screens:debug
```

All Playwright aliases use `run-game-playwright.js`; suite selection and debug
behavior are arguments to that single runner. `npm test` remains the package-wide
Node test entry point.

<!-- command-family:lore-maintenance -->
## Maintain Lore Imports

The unprefixed `fetch`, `regenerate`, message/hashtag, repost, duplicate-cleaning,
analysis, audit, and debug commands belong to the Telegram lore ingestion
surface. They are routed under `src/commands/` and some can mutate live Telegram
messages or imported data. Read the
[`Lore Command Routing`](../../src/commands/README.md) guide and use npm aliases;
they are not game image pipeline or core CLI commands.

<!-- command-family:repository-tools -->
## Repository Tools

`npm run shrink:screenshots -- <paths...>` creates reduced review copies.
`npm run scripts:docs:check` validates this README, the manifest, links, aliases,
and the Home Field command-count budget.

## Deployment Scripts

Deployment scripts are intentionally direct shell entry points because setup,
routine updates, restarts, and nginx installation have different risk boundaries:

```bash
app/scripts/operations/setup-docker-production.sh --help
bash/update-production-server.sh --help
app/scripts/operations/restart-production-server.sh --help
app/scripts/operations/setup-nginx-production.sh --help
```

Setup, restart, and nginx helpers share local parsing through
`app/scripts/lib/production-server.sh`. The routine update wrapper bootstraps
the nested game core and delegates generic Compose restart, cache cleanup,
diagnostics, and health waiting to the pinned core shell runner. Read
[`telegram-production-readiness.md`](../../docs/telegram-production-readiness.md)
before changing a production host. The update helper synchronizes submodule
URLs and runs `git submodule update --init --recursive --progress` after pulling
the app, so a fresh server clones the pinned game-core commit and an existing
server updates it. `--no-pull` skips the product Git pull but still initializes
or repairs the pinned submodule before delegation.

## Do Not Invoke Directly

Do not run files under `app/scripts/lib/` or shared domain adapters directly.
They do not own complete argument validation, mutation policy, or follow-up
checks. Likewise, compatibility wrappers and generated queue helpers are not new
workflow authorities. Use the npm aliases in this README, except for the four
explicit deployment shell entry points above.


## Social Preview

`npm run game:social-preview` renders a review PNG under `tmp/` through
`@microwavedev/backpack-game-core/tooling/social-preview`. The game owns copy,
base art and output paths; core owns the 1200x630 layouts and title styles.
Use `-- --base PATH --out PATH --layout middle-bottom --style storybook`,
`-- --all-layouts` or `-- --all-styles` for review variants.
`-- --production` writes the configured production JPEG.
The legacy `telegram` style remains an alias for the core `sky` style.

<!-- command-family:evidence -->
## Mushroom proof retention

Use Python 3.9+ on POSIX. See [retention](../../docs/evidence-retention-plan.md)
for npm run evidence:status, npm run evidence:verify, npm run evidence:pin,
npm run evidence:close, npm run evidence:replace, npm run evidence:resolve
and npm run evidence:cleanup. Keep the configured reporters. Only resolve
unneeded failures after investigation. Pin irreplaceable review evidence immediately.
Review the latest successful scenes with
`npm run evidence:compare -- latest --review`. Only the owner approves
a baseline. For disposable checks use `npm run evidence:compare -- RUN_A RUN_B SCENE.png`
and the [three local comparison recipes](../../docs/compare-scenes.md). Successful default Playwright regressions
and scratch runs expire after 24 hours. Closed final acceptance stays indefinitely.
See the retention procedure for older runs, `--resolved` and `--routine`.

<!-- command-family:asset-retention -->
## Local PNG versions

Run `npm run assets:status` for JSON inventory. [Local art retention](../../docs/asset-retention.md)
covers `npm run assets:draft`, `npm run assets:retire` and `npm run assets:cleanup`.
