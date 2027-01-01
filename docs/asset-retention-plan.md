# Local asset versions and QA history · #23

[Scope](#scope) · [Contract](#contract) · [Execution](#execution) · [Record](#record)

## Scope

«давай составим план, проревьюем и передадим новой сессии на реализацию, проследим за выполнением»

Identify the current game asset, keep its editable inputs and separate disposable versions for easy cleanup. Inventory existing history and reclaim verified surplus. Use the existing CLI, filesystem and metadata. No service, database, UI, generic dependency graph, automatic selection by age, runtime asset changes, new approvals, deployment or paid work. No space quota.

Start from mushroom-master main 7a78f3ac6cd02f68bc85092376e01754f3954319 at /Users/microwavedev/workspace/microwave-hub/mushroom-master. Hub main a16aa10. Leave unrelated edits and untracked .agent/tasks/base-8a and base-8-trees intact. No core changes. Measured 18,164,600 KiB under .agent. About 10.5 GB of PNGs have screenshot and viewport sidecars. This is classification evidence only. See [retention](evidence-retention-plan.md), [prior cleanup](../.agent/tasks/evidence-cleanup-22/evidence.md) and [art workflow](artifact-bitmap-todolist.md).

## Contract

- AC1. npm run assets:status reports logical bytes and file counts once per file, current asset IDs and paths, source gaps, protected files, QA, drafts, archive and unknowns. Read existing artifact and season metadata, Home Field registry and accepted reviews. Check hashes when available and flag mismatches. Keep all approved outputs, source chains and references. The 136 artifacts, 34 season images, 12 approved Home Field entries and seven heroes are a baseline to check, never hardcoded counts. Multiple live consumers may exist. Never infer obsolescence from absent metadata.
- AC2. Keep existing production and raw paths stable. For new attempts use one documented per-ID drafts/archive convention within existing workspaces. Current = existing accepted path and digest. After explicit sign-off identify a superseded attempt and its exact replacement, date and file hashes in a small local record. Provide a usable workflow to create this record, no manual hash transcription. No automatic movement of mixed historic trees. Keep originals, active drafts and .keep on a file's ancestry indefinitely.
- AC3. npm run assets:cleanup -- --dry-run and --apply. Allow only explicitly retired disposable derivatives after 14 days from retirement with a verified current replacement. Show per-file reason, bytes and a stable preview. Recompute before apply. Reject stale or unsafe operations. Never follow links, escape allowed roots, touch tracked, active, pinned, shared, referenced, raw, original or unknown files. Validate identities and hashes, serialize writers, record removal and handle interruption without losing unverified data. Prefer existing safety helpers. Verify repeated cleanup is empty. No scheduled deletion of legacy workspaces.
- AC4. Historical QA remains governed by evidence:cleanup. Default successful regression 24 h, superseded drafts 48 h, reviewed proof 7 days, pins and unresolved failures retained. Keep original comparisons, acceptance galleries, manifests, scripts, sources, H13, B5, H24 and partial arena review. Route new temporary captures to managed runs. Avoid a second QA expiration system. Independently inspect exact duplicate subsets in art-q2 production/closed-pilot and motion-93e1131d/3/iterations. Only coordinator may remove verified redundant copies with surviving originals and no consumers. Record exclusions and actual cost. No broad rename or removal.
- AC5. Isolated positive and negative tests with synthetic data, including wrong approval or digest, shared originals, fresh attempts, .keep, symlinks, tracked files, stale preview, recovery and repeat. Check docs, CLI and integrated suite. No destructive tests on live evidence. Document real status totals, checks, any failures and remaining risks.

## Execution

| Block | Prerequisite | Owner and write scope | Completion |
|---|---|---|---|
| P | Baseline | Coordinator edits this plan, independent reviewer reads only | Plan risks resolved before dispatch |
| I | P | New session, sole implementation writer in mushroom-master, app/scripts, npm aliases, tests and usage docs | AC1–3, AC5 code, fixtures and read-only inventory. Return diff, results and notes. No real cleanup or Git publication |
| H | P | Coordinator read-only during I | AC4 path, content, status, dependency and activity checks. No competing writer |
| V | I, H | Independent review read-only, fixes by I | Review unsafe boundaries and rerun checks before accepting code |
| F | V | Coordinator alone, reviewed cleanup, local evidence and plan, Git | Verify receipts and retained files, npm run scripts:docs:check, focused tests and serial npm test. Commit and push product main then only hub pointer on clean main. No PR merge |

## Record

- P · Plan drafted. Session IDs, review changes, inventory and verification follow here.
- P · Independent review /root/review_plan accepted with the following binding clarifications. Use assets:retire -- <family> <id> <attempt> for an explicitly signed-off obsolete attempt. Limit destructive support to new, isolated disposable output sets with an exact allowlist. Archive may be a logical state in place to avoid moving paths. Require accepted replacement digest, complete file inventory, retirement timestamp set by the tool, sealed record and live revalidation. Reject changed membership, links including hard links, new .keep, changed approval or record and unsafe recovery. Skip ambiguous assets or families lacking digest authority. Keep QA recovery scope unchanged. Prefer an idempotent verified per-file receipt over unnecessary moves. Legacy H is separate. Verify exact Git blob availability and restoration for art-q2 and both files plus gallery/script references for motion.
- I · Session 01a2d16a-a1b8-7e13-b8c3-ee837d501cb5, same product checkout and base as above. Implementation alone writes code. Coordinator requested support for actual disposable PNG output, rather than only HTML previews. No prior version may be inferred from its name.
- H · Coordinator and /root/review_plan both verified 218 MOTION-3 files against surviving finals (80,795,355 bytes) and 292 ART-Q2 build files against Git 39907e638d2784a0e7a19bfecba36eb4188feb93 (106,711,838 bytes). Retain 30 differing pairs. Require local restoration maps and warnings in both archived builds before removing any copies. The archived directories are separate from the paths read by ART-Q2 measure.py. Restore before reusing them because a recursive PNG check alone misses absent files.
- V · /root/review_plan reproduced a forged recovery path, a candidate swapped after verification and a dangling incoming symlink. Session I bound the target to the registered attempt, added private staging with conflict checks and checked incoming links. Re-review passed all three reproductions and 13 isolated cases. The negative control for an interrupted receipt stops safely for manual inspection. Corven now checks south.png separately from the registered sprite. Repeated derivatives with identical bytes no longer treat other retirement receipts as live consumers.
- I · Implementation session returned the CLI, registry checks, docs and isolated tests. The managed layout supports disposable fitted artifact PNGs. Other families and old folders remain inventory-only. No cron job or automatic retirement. On a private checkout the coordinator exercised two attempts with identical fitted PNGs, retained both before expiry and verified a zero-byte preview. See [operator procedure](asset-retention.md).
- V · Coordinator measured .agent and web/public independently before cleanup. The report matched 78,062 regular paths and 18,489,918,584 logical bytes. Current outputs had 178 matching hashes and 12 without recorded hashes. Of 190 source checks, 102 verified and 88 lacked a recorded hash. No missing or mismatching live output was observed. External or computed references need manual review and a .keep pin.

## Restore local history

The maps below are local to the original checkout. Their paths are relative to
`.agent/home-field-workspace`. Each key in `files` is relative to the map's
parent, with the original size, SHA-256 and source. Check the map digest first.
For MOTION-3 copy the named repository-relative final PNG and JSON. For ART-Q2
read the exact `git cat-file blob <revision>:web/public/<relative-path>` bytes.
Verify size and digest before creating the destination exclusively. Do not follow
links or overwrite existing paths. Restore all listed files before serving either
old build or running its historical checks. Current production files cannot
substitute for the recorded Git version.

| Map | Files | SHA-256 |
|---|---:|---|
| `motion-93e1131d/3/iterations/RESTORE-23.json` | 218 | `bae98cc052851b92516cc3746e3070e5e4c6e378fc233945c7a42cb2fc6c1c25` |
| `home-base-review/sessions/art-q2/.agent/tasks/art-q2/raw/production/RESTORE-23.json` | 146 | `d222c41a21394122a72dcaa978b68de73134356a508d067dc5db0be865dc34e3` |
| `home-base-review/sessions/art-q2/.agent/tasks/art-q2/raw/closed-pilot/RESTORE-23.json` | 146 | `d222c41a21394122a72dcaa978b68de73134356a508d067dc5db0be865dc34e3` |

- F · Verified sources against each original before deletion. Wrote the three local maps exclusively, read them back and rechecked activity and pins. Removed 510 ignored files containing 187,507,193 logical bytes. Read all 510 restore sources independently afterwards, verified sizes and hashes and confirmed the old paths were absent. This is a one-off audited operation, separate from managed retirement. APFS block sharing prevents attributing a physical disk saving from logical bytes.
- F · The first serial suite also caught the stale 86-command expectation. Session I updated the contract to 90 commands in 12 families across six directories. All 12 command-surface checks passed. See [final verification](../.agent/tasks/asset-retention-23/evidence.md).

## Completion

F · Verified the original web/public tree after removing the two synthetic
one-pixel files left by the two gacha runs. Content digests also matched the
starting snapshot for base-8a, base-8-trees, the four raw and supplied source
folders and H13, H24, B5 and Arena Migration. Replayed all 510 restore entries
in a disposable directory. Both cleanup previews were empty. The integrated
run passed 1,390 of 1,392 tests with the same two expired gacha fixtures as
the baseline. See [exceptions](../.agent/tasks/asset-retention-23/problems.md).
Product main and hub main are published in that order. The #23 closing commit
and its hub gitlink identify the integrated revision.
