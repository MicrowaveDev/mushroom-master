# Mushroom evidence retention

Session 01a2c84b-fab2-7d73-af77-67e56709e1e9, /private/tmp/mm-evidence-c84b,
ops/evidence-retention from origin/main 7b852d9d4b5eaae4854b8a93d2e65ede0e1e1819.
Only coordinator edits schema, plan and code, operates cleanup and publishes PR.
Original ~/workspace/microwave-hub/mushroom-master remains on main with unrelated
base-8-trees and base-8a. No changes to core, hub, old seals or decisions.

1. consumers (read only) identify live inputs and writers before migration.
2. Coordinator isolates runs, implements retention and checks fresh vs historical evidence.
3. migration and safety reviewers independently check coverage and deletion boundaries.
4. After negative tests, clean checkout checks, npm test and scripts:docs:check,
   preview then apply verified eligible pairs on original only. Compare journal, hashes,
   logical bytes and df, record exceptions. Push PR only, no merge.

## Operating procedure

Use npm from the Mushroom root with POSIX Python 3.9+. Do not replay old shell
scripts in a reviewed checkout. Use a disposable worktree at the recorded
revision with its pinned core and isolated database. Old output overrides are
labels or enable flags only. Read the run ID printed by Playwright and find
the original filenames under the test ID, retry and repetition in
`.agent/cache/runs/<id>/raw/`. Keep the configured reporters. Playwright results go under `raw/results`.
Forest Edge keeps the database, captures, results and paired manifest under
`raw/forest-edge`. Home Field staging and default artifact thumbnail sheets use
their own runs. New successful default scratch runs close for 24-hour retention.
Use explicit thumbnail `--out=PATH` outside cache for durable output. Sources,
processed artifact candidates, comparison sheets, review manifests and older
workspace and test-results folders stay outside automatic expiry.

1. Freeze `.agent/tasks/<task>/spec.md` before work. For a review capture set
   `EVIDENCE_TASK`, `EVIDENCE_AC` (one criterion or named matrix per run) and
   `EVIDENCE_COMMAND` to the exact safe reproduction command including opt-ins.
   Never include credentials. Run the normal game alias. Example

   ```sh
   EVIDENCE_TASK=shop-check EVIDENCE_AC=AC1 \
     EVIDENCE_COMMAND='npm run game:test:screens' npm run game:test:screens
   npm run evidence:status
   npm run evidence:verify -- "$run"
   npm run evidence:pin -- "$run"
   ```

2. The run manifest records task, HEAD, run, AC, purpose, start/end Unix times,
   command, result, retention and SHA-256 by path. Record dirty source hashes,
   core revision and test conditions in evidence. Commit the exact manifest
   alongside spec.md, evidence.md and evidence.json. Keep previous bundles
   under distinct task IDs. Pin irreplaceable inputs, unique art and unresolved
   regressions immediately by task or run ID. Keep irreplaceable originals
   outside cache. Pins have no timer. Only an explicit replacement decision
   permits retiring a reference. Never use a default suite as a durable baseline.
3. Independent reviewer checks current bytes, source, AC coverage, sidecars
   and pixels, and repeats relevant checks. Record reviewer, verdict,
   manifestSha256 and criteria keyed by AC with status, evidence and finding
   in verdict.json. Missing proof blocks acceptance. A failure requires
   CHANGES and problems.md. Commit the verdict before
   `npm run evidence:close -- "$run"`. Close checks the committed bundle,
   never grants approval. After fixes use a new run and independent decision.
4. `npm run evidence:replace -- OLD NEW` starts the 48-hour clock for a
   superseded passing draft with a newer complete run of the same task and AC.
   A new task manifest must match the replacement byte for byte. A mismatch
   protects the draft. Close a focused final run containing the acceptance
   captures and their sidecars. Keep broad regression passes in separate
   default runs. Replace each obsolete named draft explicitly, even after
   a successful rerun. An open task is never inferred obsolete by age.
   Closed independent PASS runs stay indefinitely, including prior closures
   whose files still exist. Leave [routine comparisons](compare-scenes.md)
   unpinned. Use the in-memory check or offline review and export only on
   request. Pin a specific run if it becomes irreplaceable evidence.
   New passing
   `playwright` suites with AC `regression` and no scratch task close on completion
   and expire after 24 hours. To include existing
   seven-day default regression runs older than 24 hours, add `--routine` to
   both preview and apply. This leaves ordinary expiry enabled and cannot
   be combined with `--legacy`. Earlier runs otherwise keep their recorded window.
   Worker diagnostics use the parent run ID so they enter the same manifest.
   Failed, interrupted, active and reporter-overridden runs remain protected. Once investigated,
   use `npm run evidence:resolve -- RUN` only for an unneeded failure or
   abandoned run with a recorded, stopped owner. New resolutions expire
   after 24 hours. Previous resolutions retain their seven-day window.
   To reclaim reviewed failures immediately, use
   `npm run evidence:cleanup -- --resolved --dry-run`, inspect the report,
   then `npm run evidence:cleanup -- --resolved --apply`. This scope skips
   builds and all other runs. Resolution never grants a PASS. Pins and task bundles block resolution. Old
   open runs without owner information remain protected. A `stopped owner`
   entry in the cleanup preview requires investigation before resolution.
   Status and cleanup warn above 2 GB decimal across the cache. Automatic
   cleanup runs before heavy work and after capture. A damaged run is kept
   with a warning. A broken shared journal or pin list suspends automatic
   deletion. Fix the record before manual cleanup. Never delete to meet a budget.
5. Inspect `npm run evidence:cleanup -- --dry-run` and its per-file JSON,
   then `npm run evidence:cleanup -- --apply`. A stale plan requires another
   preview. The local lock serializes writers. Stop external writers before
   manual migration. Each batch moves to private staging, checks identities
   and hashes, publishes a separate receipt in `.agent/cache/expiry/` and
   only then unlinks files. After interruption inspect pending directories
   and use `npm run evidence:cleanup -- --recover pending-<id>` to restore
   uncommitted moves or finish committed expiry. Never overwrite conflicts.
   Keep the cache metadata and expiry journal when moving the checkout.

6. Playwright registers its exclusive `tmp/playwright-UUID` before Vite and
   seals the file inventory after a successful build. Normal teardown removes
   the build. After a crash cleanup can reclaim an unchanged sealed build
   after seven days only when both the runner and web server group are gone.
   Builds are listed separately in the preview and rechecked before removal.
   Unsealed partial builds, unmarked directories, tracked files, links and
   changed builds stay for inspection. Build removal has no raw expiry receipt.

7. The reporter reserves an increasing sequence before startup. Successful
   attempts in a confirmed passing run may update .agent/cache/scenes.sqlite
   after the manifest seal, file hashes, PNG, sidecar and UI checks pass.
   A transaction replaces one key, deduplicates PNG bytes, compares against
   the explicit baseline and drops unused images. SQLite can reuse freed
   pages. Keep the sequence file with the database. Neither participates in
   raw expiry. See [review commands](compare-scenes.md).
   Each backend uses a private runtime directory for SQLite and uploads.
   Normal exit removes owned files. Subsequent runs can reclaim marked
   leftovers with stopped backend and runner, matching directory identity,
   recognized files and no pin. Investigate unexpected writes in place.
   Browser diagnostics remain subject to the existing raw retention rules.

## Verification boundaries

- `npm run evidence:verify -- RUN` checks current bytes. A legacy task ID
  checks only that task's own raw entries in reviewed.sha256. The report
  distinguishes verified, corrupt, missing and expired. All except verified
  fail current verification. Only an exact path and digest receipt proves
  local expiry. Another checkout without receipts cannot infer expiry.
- `npm run evidence:verify -- --history TASK` checks the committed decision
  and manifest binding even on a clean checkout. It makes no claim about
  raw bytes, historical product files or current acceptance. For superseded
  sources compare Git blobs at the recorded product and core revisions.
- `npm run evidence:verify -- --fresh` runs the full current E2E suite.
  For a scoped repeat use the recorded command and verify the new ID.
  Reproduction never edits an earlier verdict or implies pixel identity.
- One-time migration adds `--legacy` to both cleanup commands. It uses a
  finite inventory of closed pre-15 December tasks, checks Git verdicts and
  seals, and requires recognized screenshot pairs. Drafts have a separate
  frozen inventory and verified replacements. Original H13-recheck/inputs.py,
  H6-fix, H12-fix, H17 verify.py and old full shasum checks require their
  original bytes. Links in old findings and galleries can expire. Do not
  weaken these checks or substitute a history result for a fresh review.
  Preserve H17 gallery inputs, H24 acceptance, C2 comparisons, C6 history
  references, tree originals, ART-P and the candidate workspace.

## Execution log

- /root/consumers audited dependencies. /root/migration checked the disk and CSV.
  /root/safety found 16 extra drafts in the first preview and reviewed recovery.
  Fixed the selection and anchored both filenames and hashes. The final review
  approved 23,918 files, including 964 draft files with no replacement overlap.
- The coordinator applied the reviewed code in the original main checkout.
  The local migration.json SHA-256 was
  1c3d12d18b5dd2f308bc55b3b56d0f564d2c66b31f6a54bce0b9eb76b8b7ee8a.
  Receipt .agent/cache/expiry/pending-a8b650891d4d4fc686750130e7379540.json
  matches every entry. 11,477 reviewed and 482 superseded pairs expired.
  Outside cache, 106,929 files / 23,013,823,839 bytes became 83,011 /
  18,056,425,912. All surviving identities, sizes and modification times matched.
  Rehashed 9,593 retained entries and confirmed zero further candidates.
  df available rose from 81,109,508 to 84,673,004 KiB. APFS clones and
  concurrent disk activity make this distinct from logical size.
- Local migration.json lists held files with reasons. All 175 divergent pairs
  remain, including 60 H3, 44 H4, 52 H6, 7 B, 8 E2A-dev and 4 E2B.
  Non-PASS, unknown, unbound and younger tasks outside the finite list were
  never candidates. The historical H13 and B5 CHANGES archives remain intact.
- /root/consumers requested changes to legacy Playwright configs and expired
  draft handling. See the [proof bundle](../.agent/tasks/evidence-retention/spec.md).
- Verified eb9198e3 after repairs. /root/consumers returned independent
  PASS on all three criteria. See [results](../.agent/tasks/evidence-retention/evidence.md)
  and [decision](../.agent/tasks/evidence-retention/verdict.json).
  The final screen run stays in the original local cache for its retention
  period. The scratch checkout and earlier experimental builds are disposable.
  PR handoff on ops/evidence-retention only. No merge or hub pointer update.

## Historical QA audit, issue #24

The January 2027 audit supersedes the earlier H13 storage note. It was
a one-time review of local files at c10d0c60. Future cleanup never scans
old workspaces by name. Keep the approved gallery, required comparisons,
failure examples, unresolved cases and replacement sources. Use the runner
for disposable captures and link to it from the review instead of copying
intermediate PNGs into a workspace.

- Expired 3,730 historical screenshot pairs. Of these, 1,989 had explicit
  successors with matching screenshot names, viewports and descriptions.
  The remaining 1,741 were intermediate workspace checks reviewed separately.
  The local qa-audit receipt in `.agent/cache/expiry/` lists exact paths and
  hashes. A successor can differ visually and cannot restore the old bytes.
- H13 full, repeat and targeted passes lost 1,176 pairs after checking the
  original and final digests, the CHANGES decision and its PASS recheck.
  Final captures, failure examples, test results and both decision seals
  remain. H13 raw verification reports 2,063 verified and 2,352 expired.
  The original full H13 input check requires the old bytes.
- The separate resolved-only preview expired 3,546 files in 18 previously
  investigated runs. The next ordinary and resolved previews were empty.
