# BASE-3 · Редактор поляны · Refs #11

Основа bff5ea395a7c8e232d782b10580559fd0ee08249, отдельный клон main. [Задача](spec.md), [план](../../../docs/home-base-plan.md), [Flow B](../../../docs/user-flows.md), требование 15-B3. Временные силуэты служат для проверки поведения. Рисунки, журнал, знакомство после награды и приёмку ведут следующие этапы.

## Воспроизведение

В отдельной копии со свободными портами. Тест API требует отсутствия файла при первом запуске. Браузер создаёт собственный файл по тому же имени после завершения unit. Старые тесты пишут в свои исторические каталоги, поэтому здесь для них использованы копии с заменой только префикса пути вывода.

```sh
export HOME_FIELD_ENABLED=true HOME_BASE_PILOT=1 DATABASE_URL=''
export PLAYWRIGHT_TEST_BACKEND_PORT=23806 PLAYWRIGHT_TEST_FRONTEND_PORT=23906
export SQLITE_STORAGE=tmp/playwright-e2e-23806.sqlite
export PUPPETEER_EXECUTABLE_PATH=$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell
node --test tests/game/home-field-*.test.js tests/game/home-base*.test.js
PLAYWRIGHT_SPEC=home-base-editor.spec.js npm run game:test:e2e
npm run game:build -- --outDir ../tmp/base3-regular
npm run game:build -- --mode closed-pilot
```

[90 проверок](raw/unit.txt), [11 сценариев без повторов](raw/interaction.txt), [повтор по Flow B с метками 15-B3](raw/review.txt), [обе сборки](raw/builds.txt). В обычных JS отсутствуют API редактора, каталог и кнопка. В обеих сборках отсутствуют fieldMock и fieldEstate. У закрытого пилота есть предупреждение Vite о размере модуля Phaser.

## Проверки

- AC1. [Старт 348×620 при 125%](raw/348-home.png), [390](raw/390-home.png), [1440](raw/1440-home.png). Сценарий 9 проверяет ноль, отсутствие данных и неизвестную версию. Сценарий 11 прерывает маршрут к арене открытием редактора, затем реально начинает забег, возвращается назад и продолжает. Сервер получил один старт solo. В остальных сценариях активации арены считает тестовая функция.
- AC2. [Все клетки](raw/348-plot.png), [поворот с отступами](raw/348-turn.png), [EN](raw/348-move.png), [375](raw/375-plot.png), [1280](raw/1280-plot.png), [1440](raw/1440-plot.png). Проверены геометрия, попадание в центр и размеры от 44 px каждой клетки и обеих кнопок, масштаб героя, активный рендер без ходьбы, Escape, браузерный и Telegram Back. При уменьшении движения скрытая панель мешала возврату фокуса. Теперь панель использует inert и opacity, фокус после выхода проверен. Сценарий 6 проходит путь с клавиатуры.
- AC3. Сценарии 1–6, 8, 10. Установка, перезагрузка, смена языка, перенос и отмена, возврат, причина отказа на герое, на краю и при наложении. [Центральный фонарь](raw/blocked.png) блокирует обе площадки, после подсказки RU/EN перенос на край освобождает место для дома. [Подход к двери](raw/door.png), столкновение при y=620, обход западного угла и оба портала.
- AC4. Сценарии 7–8. [Обрыв](raw/offline.png) оставляет предварительную расстановку. PUT и GET не дошли, затем GET подтвердил прежнюю ревизию. При повторе потерян ответ принятого PUT, GET подтвердил успех без двойной записи. Отказ 403 закрывает доступ, бой работает. [Конфликт](raw/conflict.png) создан вторым HTTP-клиентом с той же сессией. Новая стена вернула героя на старт, запись повторена только по новому выбору.

[Существующие 27 сценариев](raw/regression.txt) first, movement, camera, estate и thalla прошли на этапе интеграции до окончательной изоляции импорта и уточнения глубины силуэта. Запуск через node_modules/.bin/playwright test --config=tests/game/playwright.config.js --retries=0 temp-base3- по временным копиям в tests/game с заменой .agent/tasks/ на tmp/base3-regression/. [Замер BASE-1](raw/walk-timing.json) в Chromium для исходной и расширенной карт на 390×844, один прогон с прогревом кеша. Это сравнение двух карт через тестовый переключатель. Отдельный замер серверного флага на устройстве не проводился. Физический телефон и настоящий Telegram не проверялись.

## Интерфейс для следующих этапов

- BASE-4. В web/src/home-field/base/scene.js заменить silhouette, сохранить опору placementGeometry, позицию по view.worldY и пересчёт глубины при layout. Черновик рисуется позади препятствий. В ходьбе использовать актуальную проекцию и блокировать ввод объекта при game.editing. Окно журнала открывает HomeField.openDrawer('profile').
- BASE-5. HomeField.canEdit учитывает допуск и валидный bootstrap. HomeField.edit() переключает режим. BaseEditor.select('mushroom_lantern') после mounted выбирает предмет. Для пропуска использовать change(base, base.placements, true) и saveBase(sessionKey, sent), при check вызвать с третьим аргументом true. saved и conflict возвращают состояние для события base. Первая установка выставляет introduced на сервере. Ни редактор, ни журнал не расходуют мицелий.
