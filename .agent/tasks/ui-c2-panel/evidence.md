# UI-C2-panel · #11 · 689a7648fd99e28cec7e7ac1dc6c17b8924b1501

Состав проверки в raw/reviewed.sha256. Команды и ограничения в handoff.md.

## AC1

PASS · raw/after/348-ru-closed.png и 348-ru-large-closed.png. RU/EN, пять размеров, 100/125%, кнопки от 44 px, отступ баланса 17 px. Проверки в read.mjs и raw/after.log.

## AC2

PASS · raw/browser/390-{prompt,step,5s}.png, short-insets.png, 480-balances.png и raw/browser.log. Проверены границы камеры, попадание, ориентация, касание и клавиатура. В невысоком альбомном окне панель однострочная.

## AC3

PASS · raw/after/348-ru-{bell,resume,limit,empty}.png. 20 проверок крестика по 46/46 точек, Enter без выбранного героя в RU/EN. Прямой вход, продолжение, повтор, возврат, фокус, меню и магазин в read.mjs и raw/browser.log.

## AC4

PASS · raw/{pilot,ordinary,unit,browser}.log. Обе сборки, 679 модульных и 32 браузерных теста, 97 пар PNG/JSON. Замечания первого прогона в problems.md. Решение ревьюера отдельно в verdict.json.
