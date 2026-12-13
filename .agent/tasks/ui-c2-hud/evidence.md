# UI-C2-HUD · #11 · 7e78cc9a0c614119cb195daa85aac42b56897d03

Локальная проверка файлов из raw/reviewed.sha256. Команды и ограничения в handoff.md. Полный C2 после C1.

## AC1 · PASS

Сравнение raw/{before,after}/348-ru-closed.png и 348-ru-large-closed.png. На 348–390 px оба зазора по 8 px, при увеличении по 5 px. На малой ширине с увеличением скрыт портрет. Уровень и имя выровнены слева, баланс по центру.

## AC2 · PASS

raw/after/348-ru-open.png и 1280-en-open.png. HUD скрыт, фон размыт. Проверены три колонки при 100%, зона закрытия 46 px. Первый тап без кольца, после клавиатуры контур доступен.

## AC3 · PASS

raw/after.log и raw/browser.log. read.mjs проверяет касание, вложенные уведомления, Escape, возврат фокуса, размеры и ссылку canvas. Проверки позиции, закрытия, движения и языка в home-field-controls и home-field-navigation.

## AC4 · PASS

raw/{before,after,joint}/ и raw/gallery.html. В каждой серии 40 пар JSON и PNG без brokenImages и overflowX. В after и joint нет перекрытых центров проверенных кнопок и переполнения по ширине. RU/EN, 348×620, 375×667, 390×844, 1280×900, 1440×900. При 125% моделируются отступы 16/4/10/4 px, имя Мухомория и два значения 12 345.

## AC5 · PASS

raw/after-build.log, raw/closed.sha256, raw/ordinary.log, raw/unit.log и raw/browser.log. Обе сборки прошли, в обычной сборке нет пилотных шрифтов. game:test — 678 успешно, game:test:e2e — 27 успешно. Независимое решение отдельно в verdict.json.
