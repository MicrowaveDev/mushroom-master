# Мастерская с боковым запасом

Изменения от 52cb722. Закрытый пилот, Chromium, тестовая SQLite отдельно от локального забега. В сценариях задан состав предложений, цены и списания рассчитывает игра.

- AC1 — side-348, side-375, side-390 и side-446. Проверка 36 клеток, положения запаса, пяти цен над нижними кнопками, доступности пропуска и «Готов», отсутствия вертикальной прокрутки. Отдельно insets-348 проверяет доступность управления при системных отступах.
- AC2 — ru-manual-chosen, ru-manual-placed, storage-end и suggest-placement. Проверяются клавиатура и касания, копии предметов, ошибка покупки, размещение, продажа, прокрутка, восстановление и готовность соперника.
- AC3 — ru-auto-scroll и en-auto-scroll при 125%, ru-auto-chosen, insets-1280. Проверка обучения, возврата из меню, сохранения пропуска, ручного и автоматического размещения. На телефонах краткая подсказка заменила занятую прежде карточкой область.

## Повторить в mushroom-master

```sh
D=.agent/tasks/workshop-side/raw/verified
mkdir -p "$D"
PLAYWRIGHT_TEST_BACKEND_PORT=3788 PLAYWRIGHT_TEST_FRONTEND_PORT=4788 WORKSHOP_OUTPUT=$D TUTORIAL_CAPTURE_DIR=$D PUPPETEER_EXECUTABLE_PATH=$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell npx playwright test --config=tests/game/playwright.config.js --reporter=line --retries=0 --output=$D/playwright home-field-workshop.spec.js home-field-tutorial-pilot.spec.js
npm run game:build
npx vite build --config web/vite.config.js --mode closed-pilot --outDir ../tmp/workshop-side/dist
node --test tests/game/home-field-*.test.js
```

Переменная PUPPETEER_EXECUTABLE_PATH указывает на локальный Chromium для macOS. На других системах используйте установленный браузер проекта. Снимки и метаданные остаются в raw/verified. Реальные мобильные устройства не проверялись.

Все 78 модульных тестов и обе сборки прошли. Из 17 сценариев 16 прошли на общем прогоне. После синхронизации замеров при изменении размера окна отдельно прошёл сценарий safe areas с фильтром -g "safe areas".
