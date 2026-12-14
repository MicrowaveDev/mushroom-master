# Витрина обликов закрытого пилота

- AC1 — в raw/final/browse.png выбран второй товар, базовый отмечен как надетый. Тест showcase сравнивает размеры карточек и положение отметки относительно панели покупки.
- AC2 — raw/final/348-ru-preview.png и raw/final/purchase.png. Тест проверяет сохранение выбора при возврате, неизменность баланса после примерки, покупку с подтверждением и бесплатный возврат к базовому облику.
- AC3 — raw/final/packs.png, raw/final/equipped.png и снимки витрины RU/EN. Отдельные сценарии проверяют возврат из примерки рамки без записи, фокус, навигацию и отряд. Наборы используют тестовый ответ. Реальных платежей нет.

## Воспроизведение из mushroom-master

```sh
PLAYWRIGHT_TEST_BACKEND_PORT=3773 PLAYWRIGHT_TEST_FRONTEND_PORT=4773 FIELD_NAV_OUTPUT=.agent/tasks/shop-showcase/raw/final/navigation SQUAD_CAPTURE_DIR=.agent/tasks/shop-showcase/raw/final/squad FIELD_WALLET_OUTPUT=.agent/tasks/shop-showcase/raw/final npx playwright test --config=tests/game/playwright.config.js --reporter=line --retries=0 --output=.agent/tasks/shop-showcase/raw/final/playwright home-field-wallet.spec.js home-field-navigation.spec.js home-field-squad.spec.js
node --test tests/game/home-field-*.test.js
npm run game:build
npx vite build --config web/vite.config.js --mode closed-pilot --outDir ../tmp/catalog-pilot/dist
node .agent/tasks/field-catalog/check-build.mjs
```

Снимки и метаданные остаются локально. Хеши выбранных снимков находятся в evidence.json.
