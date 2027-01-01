# Verification outside asset cleanup

The final npm test -- --test-concurrency=1 --test-timeout=90000 run passed
1,390 of 1,392 checks. Two existing Req 14-F tests expect an active gacha
pack even though the fixture window ends at 2027-01-01T00:00:00Z.
Reproduce with node --test --test-concurrency=1 tests/game/gacha-admin-api.test.js tests/game/gacha-simulation.test.js.
The [previous run](../evidence-cleanup-22/problems.md) has the same two failures.
The initial integration run also caught an outdated CLI count. The corrected
90-command expectation passed in both focused and full checks.

An interrupted write of the removal receipt stops cleanup pending manual
inspection. See [recovery](../../../docs/asset-retention.md#retire-and-clean-up).
