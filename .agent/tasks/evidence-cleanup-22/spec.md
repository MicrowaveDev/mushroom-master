# Local evidence cleanup (#22)

> давай разбери все спорное в .agent саб агентом, удалим лишнее и исправь логику штатной очистки, чтобы это больше не копилось

- AC1. Age new successful default Playwright regressions out after one day.
  Keep pins, unresolved failures, independent reviews and custom tasks protected.
  Require explicit preview and apply for shortening older default runs.
- AC2. Keep worker diagnostics with the parent run. Resolve the intentional
  synthetic rejection only after checking its exact output and assertions.
- AC3. Verify the audited cleanup against the journal, retain original assets,
  historical inputs and untracked work, and check a second preview.

Use isolated retention tests, real Playwright workers, and the original local
cache for the reviewed expiry. No gameplay changes or blanket age-based
deletion of art workspaces.
