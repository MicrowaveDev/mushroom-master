# Evidence follow-up #20

[Scope](#scope) · [Checks](#checks)

## Scope

Requested five changes on #19, origin/main 9fea1435. Coordinator
01a2c868-6e3c-7301-8fc5-67754e01f36b owns all edits and PR in
/tmp/mushroom-evidence-9fea1435. No archive migration, paid work, core,
original checkout or old manifest edits. No open product questions.

1. Isolate bad records, check successor, remove routine reporter overrides,
   explicitly resolve discarded failures. Keep pins and stale-plan rejection.
2. After 1, use seven-day runs for reproducible outputs only. Parallel read-only
   paths review found Home Field staging and thumbnail defaults are disposable.
   Artifact processed batches are candidates and contact sheets carry comparison
   state. Keep those, source and candidate review interfaces intact.
3. Prove Playwright build ownership and inactivity before crash cleanup.
4. Warn above 2 GB without changing eligibility.
5. Update operator instructions, exercise isolated fixtures and review the diff.

## Checks

Coordinator runs temporary Git and fake-clock safety tests including 100 runs,
local generation and browser smoke, npm test and script validation. Independent
read-only review before PR. No merge.

## Results

All five changes implemented. Temporary fixtures passed 15 retention checks
including 100 begin/finish cycles. Full npm test passed 1379 tests. Script
validation passed for 86 commands. Home Field preview passed with eight
verified files and the default artifact thumbnail verified. Forest Edge
retained five verified files after the same label mismatch on both 9fea1435
and this branch (forest-edge.preview.js line 184, expected “Войти на арену”,
actual “К арене”). The 12 verified local inputs were removed from both
temporary copies. No gameplay or assertion changes for that mismatch.

Independent review led to preserving onEnd failure reporting, checking the
detached preview group, isolating browser scratch, checking build entries
through directory handles and rejecting invalid pin lists and timestamps.
No automatic removal of incomplete builds before sealing. No legacy apply.
