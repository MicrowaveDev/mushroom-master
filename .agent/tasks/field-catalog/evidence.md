# Проверка витрины поляны

Пилот на базе 77baa51, core ffd5d2f. Каталог открывается из меню и кошелька. По предложению ревьюера покупка сохраняет положение плитки, ошибка изображения рамки относится только к ней, а при нехватке спор можно вернуться к пополнению. Платежи проверены локально на тестовом сервере.

## Передача

- C3. В отряде остаётся экипировка полученных обликов. Не терять имя активного бойца при просмотре другого, предупреждение о Classic и отступ между рядами при 348 px.
- B2. Событие под портретами сохраняет последнюю содержательную строку при step_start. В раскрытом журнале выбранная строка имеет приоритет. Сохранить спокойное выделение скорости.
- C5 и A4. Список товаров живёт в FieldCatalog, доступность и цена обликов поступают из bootstrap. Входы ведут на shop → preview → checkout либо shop → checkout. В кошельке остались пополнение и переход в магазин. Пакеты доступны в магазине при соответствующем флаге. Примерка ничего не списывает. Только явно подтверждённая покупка облика меняет баланс и надевает его. Серверные правила рамок не менялись. Рамки остаются default/preview до появления разрешённых предложений. Предметы — будущая категория, отделённая от магазина за монеты забега.
- Сборки. Оставить динамический импорт каталога под проверкой режима. Проверять отсутствие ресурсов пилота в Classic через check-build.mjs.

## Воспроизведение

Из корня mushroom-master. Сырые файлы локальные, пути ниже относительно каталога задачи. Браузерный прогон использует отдельную тестовую SQLite.

```sh
node --test tests/game/home-field-*.test.js
npm run game:build
npx vite build --config web/vite.config.js --mode closed-pilot --outDir ../tmp/catalog-pilot/dist
node .agent/tasks/field-catalog/check-build.mjs
FIELD_WALLET_OUTPUT=.agent/tasks/field-catalog/raw/final npx playwright test --config=tests/game/playwright.config.js --retries=0 'home-field-(navigation|wallet|arena|workshop|community|squad|surfaces)\.spec\.js'
```

Поэтапные прогоны пересекаются. 77 модульных тестов, 47 сценариев основной серии, ещё 2 сценария размеров и языков, 18 повторных сценариев входа, оплаты и возврата с двумя новыми маршрутами. После разделения сборок 14 повторных сценариев по каталогу, включая 390 H3 и все home-field-wallet. Скриншоты surfaces сохраняются в tmp/h18-e2e, локальная копия в raw/surfaces.

| Критерий | Функциональная проверка | Снимок с проверкой геометрии |
| --- | --- | --- |
| AC1 | home-field-wallet, список и фильтр | raw/final/348-ru-skins.png |
| AC2 | home-field-wallet, buy from preview, top-up, balance, packs | raw/final/348-ru-preview.png, raw/final/348-ru-low.png |
| AC3 | home-field-navigation, отсутствие покупки рамки и возврат | ../home-field-h3/raw/navigation/390-ru-frame-preview.png |
| AC4 | home-field-community, home-field-navigation, home-field-squad | ../home-field-h3/raw/navigation/390-ru-notifications.png, ../home-field-h3/raw/navigation/390-ru-squad.png |
| AC5 | home-field-workshop B1, home-field-arena, home-field-surfaces | ../home-field-h9/raw/frames/suggest-placement.png, ../home-field-h10/raw/frames/insets-375.png |

## Корректировка витрины на 726cdc8

AC6–AC8. 17 сценариев прошли. Проверены обновление баланса в шапке после покупки, отдельная подложка цены, выравнивание подписи и стоимости, область кадра и доступность нижнего ряда при прокрутке. Вручную сверены лица 6 бойцов в RU и EN. Фотографии первой серии смещены вниз по исходнику на 33% от доступной обрезки. Иллюстрации выровнены по верху. Примерка показывает полный исходник. Сборки Classic и closed-pilot прошли check-build.mjs.

Команда для воспроизведения новых снимков из корня игры

```sh
FIELD_WALLET_OUTPUT=.agent/tasks/field-catalog/raw/checkout-ui npx playwright test --config=tests/game/playwright.config.js --retries=0 home-field-wallet.spec.js
```

Снимки AC6 и AC7 — raw/checkout-ui/348-ru-skins.png, raw/checkout-ui/348-ru-preview.png. AC8 — raw/checkout-ui/{348,1440}-{ru,en}-catalog-*.png. Исходная галерея raw/final оставлена для сравнения.
