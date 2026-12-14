# #11 · A3 / H18.3

Рабочая копия /tmp/mb-ui.rLPkL802/A3 на main. Старт bdebf21, по передаче B1 fast-forward до 77baa51, затем по передаче FieldCatalog до 762a44e329ea73b6ad1eb026b16fccfe6ba03e3e. Обе серии сняты заново на последней базе. Core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2 чистый. [Критерии](spec.md), [доказательства](evidence.md), [галерея](raw/gallery.html), [независимый вердикт](verdict.json), [диагностика](problems.md).

## Перенос координатором

- app/server/create-app.js и app/server/services/{profile-runtime-service,window-frame-service}.js
- web/src/main.js, web/src/pages/RunCompleteScreen.js и web/src/home-field/{recap-frame.css,rewards.css}
- tests/game/{window-frames.test.js,home-field-rewards.spec.js} и docs/{game-requirements,user-flows}.md. Сохранены маршруты мастерской B1.
- Верхний уровень .agent/tasks/home-field-h18-3/, raw/.gitignore и raw/reviewed.sha256. Остальные raw, БД, tmp, сборки и test-results оставить локально.

До переноса в корне копии выполнить python3 .agent/tasks/home-field-h18-3/verify.py и shasum -a 256 -c .agent/tasks/home-field-h18-3/raw/reviewed.sha256. Команды съёмки и границы проверок в evidence.md. Не коммитил и не публиковал. Планы и ядро без изменений.

## A4 + C4

Входы из меню и кошелька уже ведут на плитки FieldCatalog. Сохранить shop → preview → checkout для обликов и возврат к плитке. Рамки доступны только для просмотра, продаж рамок нет. Исходный FieldPage из 762a44e сохранён без изменений, предыдущая правка массива отдельно в /tmp/a3-77baa51.rQ1r6z7u/web/src/home-field/FieldPage.js, не переносить. Класс live-recap-frame ограничивает отступы итогами. A4 ведёт состояние примерки. Использовать recapFrames из RecapFrame.js и state.bootstrap.windowFrames. Права определяет сервер. Отсутствие windowFrames не даёт права на операции. Итоги показывают C при отсутствии данных. На явное применение после ответа обновлять весь снимок текущего аккаунта из GET /api/assets/frames, с защитой от устаревших ответов. refreshWallet частичный и рамки не обновляет. При отмене, выходе и смене аккаунта сбрасывать локальную примерку. Серверные флаги не включать на общем сервере. Сверить обычную сборку на отсутствие RecapFrame и PNG после изменения магазина. Для сборки пилота повторить профильные проверки с новым входом. Реальные устройства, PostgreSQL, платежи, приглашения и H24 вне проверки.
