# G4 · #11 · frozen before implementation
Base f4ae376e590d4658cb571ae5eb00584d4b5a9880. Immersive Home only.
«Взять контракт G2/G3 и Cozy. Обучение внутри сцены, короткая подсказка «Коснись травы, чтобы идти» и эквивалент для мыши/клавиатуры, доступное кольцо с мягким пульсом. Не перекрывать путь/клики, не двигать автоматически, не обучать повторно по факту успешного перемещения. Учитывать reduced motion и смену игрока, малые размеры.»
Assume success remembered locally per bootstrap player, across sessions on this browser. Real assets only, no production, publication, commits, ledger, G5+, physical Telegram or #12 changes.
- AC1 Check F availableQA and G1–3 verdicts, preserve proof, use disposable APFS copy and SQLite, authenticated game:start /home?field=1, clean up.
- AC2 Localized accessible touch and mouse/keyboard guidance inside scene, soft pulse, live RU/EN, both reduced motion settings.
- AC3 Reachable ring on grass clear of gates, hero and HUD. Click-through, no scroll, small and rotated layouts with insets, 390×844 and 1440×900 PNG + JSON and movement sequence.
- AC4 No auto movement or accidental battle. First tap, mouse and keyboard live. Only actual movement dismisses, including teleport. Blocked or cancelled input and HUD do not complete.
- AC5 Success survives return, isolated on account switch. No hint without hero.
- AC6 Update requirements and flow. Run game:test, game:build, game:test:e2e camera, controls, first movement and field regressions. Independent review by hash.
