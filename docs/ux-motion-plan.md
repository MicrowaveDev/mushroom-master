# Feedback and transitions in the first run

Baseline 93e1131d. A player on a phone should see what changed after spending coins, finishing a fight or moving to a new location. The coordinator owns integration and this document. Three independent sessions own the following changes and their focused regression checks.

| Task | Scope and acceptance | Status |
| --- | --- | --- |
| MOTION-1 | Workshop purchase and placement. Keep the first cell at a stable Y through selection, purchase and placement (baseline 112 → 134 → 112 at 375×667). Briefly highlight confirmed spend, reserve destination and changed bonus. No false confirmation on failure or repeat on unrelated renders. Keep drag and tap usable. | Verified |
| MOTION-2 | Round rewards. Reveal medals and fill progress once per result. Summary, collapse and reopen preserve final values. The next result gets a fresh reveal. Rotate disclosure chevrons where applicable. Keep actual awards unchanged. | Verified |
| MOTION-3 | Hero selection, first workshop and meadow ↔ arena entrance. Keep the chosen hero visible while starting, remove the old mushroom interstitial and handle failure. Switch portraits or chibis without flashing an unloaded image. Try a short 160–220 ms scene fade. Retain navigation, back and focus. | Verified |

Use existing transitions and assets. Respect reduced motion, keep state immediate, avoid extra timers blocking input and preserve RU and EN. No new continuous decoration on auth or battle. Verify at phone size, including a narrow screen, and check interruption, keyboard and reduced motion. Review combined changes, run regression tests and build before handoff.

## Verification

- MOTION-1 (6dc8b83d). The cell stayed at y = 109.78 CSS px at 375×667 through all three states. The motion test covers widths 320, 348, 375, 390, 430 and 1280, both reduced-motion controls and rejected operations. The 540 ms glow marks confirmed changes.
- MOTION-2 (ead8c686). The first result played one ribbon, three medal entrances and one progress fill. No repeats on summary, return, collapse or restore. A separate two-round test checks a fresh reveal in the next battle.
- MOTION-3 (e80d6a61). The scene retains the selected fighter with a portrait fallback during slow image loading. Rejected saves restore focus. The road and meadow fade for 180 ms with navigation available immediately.

The combined production build and 20 targeted Chromium scenarios passed in first-pick, first-round-guide, hero-entry-motion, round-motion and workshop-motion. Real-device and Telegram verification remains outside this browser pass.
