## LEGACY · CLEAN-3 · проход 1

**База:** Mushroom `main 01104c5`, core `ffd5d2f`. Статический аудит, без изменений, генерации и запуска тестов. Целых экранов, готовых к удалению, нет.

### CLEAN-1 · кандидаты

- **Три реэкспорта** `web/src/components/{AchievementBadge,SeasonRankEmblem}.js`, `composables/useTouch.js`. Потребителей локальных путей в клиенте, тестах, Vite и скриптах не обнаружено. `FieldJournal.js:1`, `RunCompleteScreen.js:3` используют core напрямую, профиль — core `ProfileScreen`. `useBackpackInteraction.js:4` использует core `createBackpackInteraction`. В `package.json` нет `exports`, внешние deep imports статически исключить нельзя. Удалять отдельной группой с обновлением `docs/backpack-game-core-extraction-inventory.md:438–439,474` (описание useTouch устарело). Проверить профиль, Журнал, награды, touch и обе сборки.
- **Экспорты replay.** `BATTLE_EFFECTS`, `STATUS_EFFECTS`, `getReplayCombatantName` не имеют найденных локальных потребителей или документированного обязательства совместимости. Убрать только эти имена. Сохранить `replayFighterEffects` → `ReplayDuel.js:5`, `formatReplayEvent` → `useGameState.js:12`, `useReplay.js:3`, `ArenaStage.js:2`, оба `tests/web/replay-*.test.js`.
- **Продажа — важное уточнение плана.** Перетаскивание живо! `docs/user-flows.md:619`, `RunHud.js:35,51` → core `BackpackSaleAction` → `data-backpack-drop-zone="sell"` → core `useBackpackInteraction.js:366–395,224–230` → `main.js:277` → `sellRunItemAction`. Сохранить обе HUD-зоны, меню, цену, pointer/touch и `workshop.css:311–313`.
- Устарела только цепочка `ShopZone.js:48,137–143` → `PrepScreen.js:260–262` → `main.js:1146–1147` → `useGameRun.js:572–594,616` и локальный `SellZone.js` (импорт только тестовый). **Оставить `:show-sell-zone="false"`**, иначе core `ShopZone.js:43–45,278–284` вернёт старую зону. Пересмотреть `sellDragOver`, `runSellPriceLabel`, `sellArea` и фикстуры. Сначала заменить assertions `artifact-grid-view-model.test.js:171–174,312–322`. Добавить к проверкам `solo-run.spec.js:148,913–918`, Workshop, coverage-gaps, успешный drop, отмену и отказ без потери предмета. Отдельный коммит после освобождения общих файлов.

### CLEAN-2/3 · защитить

- `main.js:44–75,461,476,600,1107` и `ReplayScreen.js:4–5` сохраняют Classic, динамический ReplayDuel, выбор оформления и старые ссылки. `Arena.js:31`, `FieldJournal.js:140` используют общий ArenaStage. Сохранить H9→H10→H11, историю, Back, ошибки и героев без листа.
- `ArenaStage.js:5` загружает arena.css, Vite `:16–27` подключает woodland-type.css → woodland-surfaces.css. Сверить оба режима после ARENA-5. Локальный `hits/index.html:6,11,73` зависит от A2.
- Preview защищён `useAuth.js:12`, preview/playable specs и `app/shared/home-field/README.md:103`. `frame-preview.js:35` динамически загружает RecapFramePreview. Мост grid-cell-classification закреплён инвентаризацией `:467`. Кадры 64 px реально читают `mountField.js:92–93,172` и `web/home-field-pilot.js:20–26`.
- **Classic удалять только после §15-L** (минимум один релиз после GA), повторного аудита, обновления требований и доказанного восстановления start/resume на том же маршруте без потери прогресса и повторного старта. Проверить обе сборки, сеть, контрольные кадры и откат каждой группы.
