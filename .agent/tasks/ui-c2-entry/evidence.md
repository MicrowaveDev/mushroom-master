# UI-C2-entry · #11 · 7012552026d9153cd33ec4bd9d4e97dedca32373

Проверенные файлы в raw/reviewed.sha256. Воспроизведение и ограничения в handoff.md.

## AC1

PASS · Открытие с поля и возврат к колокольчику в read.mjs, raw/after/348-ru-bell.png, переходы в home-field-community и home-field-navigation. В мобильной шапке обе круглые кнопки 46 px.

## AC2

PASS · Четвёртая кнопка «Магазин», raw/after/348-ru-open.png, 348-ru-shop.png. Три PNG сверены с docs/frame-shop-plan.md. Нет покупки, записи или выдачи. Вложенный Back возвращает фокус на «Магазин».

## AC3

PASS · raw/after.log и 80 пар PNG/JSON в raw/after. RU/EN, пять размеров, 100/125%, поле, меню, магазин и уведомления. Нет brokenImages, горизонтального переполнения и заблокированных центров проверенных кнопок. На 348 px левая пара соприкасается, зазоры справа 7 px или 5 px при увеличении. Отступ нулей справа 37 px в RU, отступ 12 345 при 125% — 18 px.

## AC4

PASS · raw/pilot.log и ordinary.log, проверка изоляции в check.sh. raw/unit.log 678/678, raw/browser.log 21/21. Решение ревьюера отдельно в verdict.json.
