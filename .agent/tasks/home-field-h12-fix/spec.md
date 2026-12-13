# H12-fix · #11 · H13 AC7 P1
Base 7dc2da3025a557d92f4f30879dfbcae44f1af7f4. Follow docs/immersive-game-sessions.md shared checks and Review from docs/home-field-sessions.md. Scope limited to temporary bootstrap failure, account isolation, logout and recovery for Flow F, §12-A/B/D. No other H13 defects, session ledger, production, messages, external sign-ins, commits or publication. Use disposable APFS clones, local SQLite, avoid 4395/3395. Chromium simulation only.
- AC1 Confirm H13 CHANGES, preserve prior proof, reproduce baseline 503 and loss of client key with valid server run.
- AC2 Preserve the session and original URL after 503, abort and connection loss. Explicit bounded retry, same run, round, backpack and shop, one start.
- AC3 Recover the same completed summary on retry and fast full navigation away from pending /profile without restoring a test key.
- AC4 Reject an actual 401, never display unvalidated private cache, preserve logout and ensure delayed responses cannot overwrite newer sessions or attempts.
- AC5 Accessible localized recovery in both builds, RU/EN, mobile 390×844 and 375×667 with insets and desktop 1440×900. Check focus, touch, reduced motion, reachability, overlap, no premature field.
- AC6 Both builds, game:test and targeted Playwright regressions, flow docs, exact hashes, evidence and independent verdict.
