# H3a · #11 · локальная проверка

База 8df0e9ecccd01bec28c954964b358a6c3b9c331b. Точные файлы перечислены в raw/reviewed.sha256. Пути raw/ относительно этого каталога. Для каждого PNG сохранён JSON. Аргументы проверок запускать отдельно из корня Mushroom через bash .agent/tasks/home-field-h3a/check.sh. Прямые вызовы Python и Node показаны полностью. Условия повторения и ограничения приведены в handoff.md.

## AC1 · PASS
Проверены H3-icons, H3, H2, H1 и G7 с учётом исторических Git blobs. APFS, отдельная SQLite, без .env и производственных действий.

Проверки — python3 .agent/tasks/home-field-h3a/proof.py --inputs

Материалы — raw/input-icons.log raw/history-final.log check.sh

## AC2 · PASS
На живой поляне кремовый вариант закрывал портал на десктопе и отдавал приоритет журналу. Двухколоночный список сокращал место под иллюстрации. Выбраны три колонки без плиток, компактная нижняя строка и правый нижний угол на широких экранах. Исходный before на 99575eda, design с временным оформлением до H3-icons.

Проверки — before design after

Материалы — raw/before/390-menu.png raw/before/1440-menu.png raw/design/390-menu.png raw/design/390-list.png raw/design/1440-menu.png raw/design/1440-list.png raw/design/first.css raw/after/390-menu.png raw/after/1440-menu.png

## AC3 · PASS
Восемь подписанных кнопок. Пять неизменённых PNG и три игровых иллюстрации. Мягкое стекло, линия света и листья ограничены общей оболочкой. Визуальное исключение из плоского стиля согласовано для отделения управления от движущегося поля. Свет и тень не дублируются на каждой кнопке.

Проверки — build + node .agent/tasks/home-field-h3a/icons.mjs

Материалы — raw/pilot/390-menu.png raw/pilot/375-menu.png raw/pilot/1440-menu.png raw/icons/final.png raw/modes.log web/src/home-field/FieldWindow.js

## AC4 · PASS
Медальон Тхаллы, два равных столбца балансов после замечания AC4, одно действие Арены, светлая область чтения и тёмные метрики. На белом под пиковым бликом минимум 4.61:1 для проверенных пар. Диагностические снимки поверх яркого портала и при удалении правила @supports из CSSOM.

Проверки — after build browser + python3 .agent/tasks/home-field-h3a/contrast.py

Материалы — raw/after/390-portal.png raw/after/390-fallback.png raw/pilot/390-hud.png raw/pilot/1440-hud.png raw/navigation/390-en-wallet.png raw/navigation/1440-ru-wallet.png raw/windows/mobile-ru-stats.png raw/windows/desktop-en-stats.png raw/pilot/pilot.png raw/contrast.log

## AC5 · PASS
Проверены границы, центры и отсутствие пересечений, переключение RU/EN, отступы Telegram, короткий экран, поворот, изменение размеров и прокрутка. Размеры иконок в закрытой сборке проверены через DOM.

Проверки — browser build

Материалы — raw/navigation/390-en-menu.png raw/navigation/1440-ru-menu.png raw/navigation/375-ru-menu.png raw/browser.log raw/modes.log

## AC6 · PASS
Один выход, фокус клавиатуры 3px, контур на touch 0px. Escape, Telegram Back, browser Back, reduced motion и десять циклов. В headless Chromium за 45 интервалов до и после открытия p95 requestAnimationFrame до 9.3 мс, открытие до двух кадров 15.7–16.6 мс. Это локальная выборка, не оценка физического устройства или длительности анимации.

Проверки — after browser

Материалы — raw/after/390-keyboard.png raw/after/1440-keyboard.png raw/after.log raw/browser.log tests/game/home-field-navigation.spec.js

## AC7 · PASS
Проверены /home без параметров в closed-pilot, Classic в обычной сборке даже при field=1, все пути меню, повтор после ошибки, возврат и сохранение забега. Принудительное отключение и неподдерживаемый герой проверены в e2e. Обычная сборка содержит статические PNG, но не загружает сцену и не показывает полевой интерфейс.

Проверки — build browser

Материалы — raw/modes.log raw/browser.log raw/pilot/390-menu.png raw/navigation/390-en-wallet.png raw/navigation/1440-en-friends.png

## AC8 · PASS
675 модульных тестов. Из 46 браузерных 45 прошли сразу, один после таймаута page.screenshot в 6000 мс. Повтор пяти тестов навигации отдельно прошёл с первого раза. Обе сборки завершены, предупреждение Vite о крупных чанках сохраняется. Новый тест в существующем *.spec.js, проверка ширины H2 обновлена с 548 до 460 только для меню. Токены и границы для H4–H12 описаны в handoff.md. Независимая оценка хранится отдельно в verdict.json.

Проверки — unit browser navigation build

Материалы — raw/unit.log raw/browser.log raw/navigation.log raw/build.log raw/pilot.log handoff.md docs/user-flows.md
