# Retention checks

Reviewed Mushroom eb9198e30c9df6fa52d007663da089d7e3ecf1ad with pinned core
acbe60ef0fe1094f1b7e275418e3907d5a8a3cc7 on macOS, Node 22 and Python 3.9.

- AC1. npm run game:test:screens passed 3 tests. The manifest binds all 45
  PNG/JSON pairs in dd72b21803274ca1840e8ef7598a2399. The storage review
  did not reassess game visuals. Earlier targeted runs passed 6 navigation,
  22 community/effects and two repeated navigation tests with an overridden
  reporter. BASE-6 discovery listed 68 tests across nine specs. An explicit
  output override failed before Playwright could clean the directory.
- AC2. npm test passed 1,379 tests including nine Python scenarios.
  npm run scripts:docs:check reported 85 aliases across 11 families.
  Verified 56 legacy decision bindings without ignored captures. Original
  H17 current verification rejected 3,298 expired entries and verified 568.
  H17 history separately verified the decision binding to 3,909 records.
- AC3. See [migration totals and audit](../../../docs/evidence-retention-plan.md#execution-log).
  Local receipts and the pre/post file inventory agree. No remaining
  candidates in the same migration. No full gameplay E2E or private art
  suite was claimed. Historical snapshot scripts require their own revision.
