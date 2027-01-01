# Wider test suite

On 2027-01-01, npm test -- --test-concurrency=1 --test-timeout=90000
passed 1,389 of 1,391 tests. The two Req 14-F tests for promoted runtime
packs expect an active pack after the fixture end time of 2027-01-01T00:00:00Z.
Reproduce with node --test --test-concurrency=1 tests/game/gacha-admin-api.test.js tests/game/gacha-simulation.test.js.
The first parallel pass also failed a battle reaction assertion and stalled
in the admin image test. Both passed on the serial run.
