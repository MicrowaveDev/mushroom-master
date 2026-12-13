# H14 · Библиотека · #11

База 085eea86b7cf563ad1bb0e1714325b58c4e3e9f3, core 7b832090a98b0f5f401b92b90a02312eef62e869. Состав результата в raw/reviewed.sha256. Локальный Chromium, одноразовая SQLite, копии APFS. Повторять только в новой копии с отдельным raw по [инструкции](handoff.md).

## AC1 · Исходное состояние

[Вход](raw/input.log) подтверждает H13 CHANGES, обе правки и H13-recheck PASS. На старых кадрах H13 и повторной проверки видна часть 6. Воспроизведено на базе без изменений интерфейса через `env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/home-field-h14/check.sh before`. Сначала [JSON](raw/before/375-ru-library.json), затем [PNG](raw/before/375-ru-library.png). overflowX false. В [замерах](raw/before.log) ширина надписи 98 px при расчётном бюджете 90. На [348 EN](raw/before/348-en-library.png) число полностью скрыто.

## AC2 · Читаемость

Для всех новых кадров и проверок ниже команда из корня Mushroom — `env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/home-field-h14/check.sh after`. Сравнить raw/before и raw/after по одинаковым именам. 40 пар на каждую сборку пилота, RU/EN × 348, 375, 390, 1440 × library, mixed, article, long, large. Проверка в read.mjs открывает /home без query. На обеих версиях подменён только заголовок последнего термина в индексе для переноса длинных слов. long и large увеличивают корневой размер до 125%.

[375 RU](raw/after/375-ru-library.png) · [348 RU](raw/after/348-ru-large.png) · [390 EN](raw/after/390-en-library.png) · [1440 RU](raw/after/1440-ru-article.png). Соседние JSON показывают размер, заголовки, изображения и ширину. [Замеры](raw/after.log) учитывают ширину каждого варианта и подсказки поиска при текущем шрифте с резервом 24 px под системный значок сверх отступов. Это консервативная оценка, фактическую обрезку сверять по PNG. На 375 RU надпись занимает 113 из 279 px. На 348 RU при 125% поиск занимает 203 из 252 px. Проверены границы диалога с Telegram insets, зоны от 44 px, перекрытие и ширина элементов. Сохранены стекло, иконки и плоские строки. В тесном контейнере обе иконки над подписями.

## AC3 · Взаимодействия

[Все категории](raw/after/348-ru-long.png) сохраняют подписи, [персонажи](raw/after/348-ru-library.png) показывают имя один раз. read.mjs проверяет Escape после поиска, Telegram Back на 348/390 и browser Back на 375/1440 после прокрутки к последнему термину. Сохранены фокус и scrollTop. [Клавиатура](raw/dev/keyboard.png) и [прототип](raw/dev.log) проверены через npm run game:start с локальной сессией, /home?field=1, Tab, выбор по первой букве C, Enter, Escape. Playwright проверяет также reduced motion, пустую выдачу, ошибку индекса, загрузку, отсутствующую статью, [повтор](raw/frames/375-retry.png), [длинный текст](raw/frames/375-long.png), заблокированные разделы, связи и возврат.

## AC4 · Шрифты

[Исходные байты](raw/fonts.sha256) сверены с локальными @fontsource-variable/{alegreya,nunito} 5.3.1. [Пилот](raw/after.sha256) сохраняет обе лицензии OFL 1.1 и четыре WOFF2 без изменений. В [обычной сборке](raw/ordinary.sha256) только прежний source-serif-4. Проверка Chromium CSS.getPlatformFontsForNode в raw/after.log показывает AlegreyaRoman-Bold 700 на заголовках, Nunito-Bold 700 на именах и Nunito-Medium 500 на описаниях обоих языков. Все запросы шрифтов локальные. При переключении на рецепты фильтр возвращается к прежней гарнитуре.

## AC5–AC6 · Проверки и передача

[Обычная сборка](raw/build.log), [закрытая с валидатором](raw/after-pilot.log), [game:test](raw/unit.log), [game:test:e2e](raw/browser.log). В существующем home-field-book.spec.js добавлена проверка внутренней ширины, включая 348 px. Повторены navigation и windows. Проверены возврат в подготовку, обычный режим, прямая ссылка /wiki, принудительный откат, отключённый пилот и другой герой. Предупреждение Vite о крупных чанках сохраняется. [Передача и ограничения](handoff.md). Независимое решение в verdict.json вынесено за пределы собственного манифеста.
