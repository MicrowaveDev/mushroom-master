# Workshop В · #11

Рабочая копия mushroom-master на main. Исходная версия 8ec8b17.
WR1 10acd1d исправляет возврат фокуса, края прокрутки, пустую витрину и подписи очков.
WR2 в отдельной сессии 01a2affe-a347-7093-8188-62cd39191c71 получил эту версию и сценарии мастерской из docs/user-flows.md. Код 9d2f644 и 45e2893.

Два независимых ревью телефона и десктопа запросили правки. На первом проходе обрезалась верхняя цена, на широком экране соседние цены расходились, фон закрывал рисунок сумки, значки сдвигались вместе с изображениями, штраф сливался с подложкой. Повторное визуальное ревью raw/wr2 на 9d2f644 прошло у обоих. Дополнительно 45e2893 убирает прокрутку после авторазмещения при увеличенном тексте. Итоговый прогон проверяет и этот шаг, и отмену выхода на 348, 390 и 1280 в RU и EN. Проверки в Chromium с эмуляцией, физическое устройство не использовалось.

## Воспроизведение из корня игры

```sh
D=.agent/tasks/workshop-review/raw/final
mkdir -p "$D"
npm run game:build
npx vite build --config web/vite.config.js --mode closed-pilot --outDir ../tmp/workshop-review/dist
node --test tests/game/home-field-*.test.js
PLAYWRIGHT_TEST_BACKEND_PORT=3788 PLAYWRIGHT_TEST_FRONTEND_PORT=4788 WORKSHOP_OUTPUT=$D TUTORIAL_CAPTURE_DIR=$D npx playwright test --config=tests/game/playwright.config.js --reporter=line --retries=0 --output=$D/playwright home-field-workshop.spec.js home-field-tutorial-pilot.spec.js
```

Снимки и JSON остаются локально. Публикация в Git без деплоя.

78 модульных тестов и обе сборки прошли. В первом полном прогоне прошли 18 из 19 сценариев. B1 не открыл меню продажи сразу после перемещения клавиатурой. После ожидания разблокировки prep-ready сценарий успешно прошёл три раза подряд с --grep 'B1 buy' --repeat-each=3 --workers=1. В raw/final 85 пар PNG и JSON, без горизонтального переполнения, битых изображений и служебных токенов.
