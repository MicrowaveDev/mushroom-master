# B3 · 6196c09 + четыре файла кандидата · core ffd5d2f
Команды из [handoff](handoff.md), bash "$f/run.sh" с указанным режимом в чистом окружении. Для каждого PNG рядом JSON. Прежние H10/B2 проверяли три элемента старой стопки. В B3 урон переехал в отдельную метку, в стопке при 2× остались блок и оглушение.

## AC1 PASS
after, browser. raw/after/ru-live-fx-185.png показывает удар вправо на 1 HP, осталось 124 HP. raw/after/en-history-fx-185.png показывает удар влево, 22 урона, 78 HP, блок 2 и оглушение. raw/arena/cast-review.png, 15 crop-*.png, cast-kirt-default.png, pending.png, skip-left.png, skip-right.png, lethal.png. Оба направления, замер полосы лица, хвоста, раздельных меток, сохранённый статус и отсутствие ложной метки при нуле. На эскизе bubble.png урон на изображении, в B3 он вынесен выше рисунка напротив реплики.

После CHANGES проверены raw/arena/repeat-left-2.png, repeat-right-2.png, repeat-left-8.png и repeat-right-8.png. Урон и сохранённое оглушение расположены друг под другом. E2E 7 проверяет зазоры, отсутствие статуса при нуле и обе стороны на 348 при 125%. Первый набор хранится в raw/change/first и не входит в счётчик актуальных пар.

## AC2 PASS
after. raw/after/ru-live-fx-fast.png и en-history-fx-fast.png, файлы *-timeline.json и *-log.json. Сверка verify.py подтверждает равенство боя и повтора от начала до конца, RU 62, EN 19, без потери записей. На 8× в каждом событии ноль видимых стопок, одна метка текущего удара только в action. Исходный журнал содержит полную запись.

## AC3 PASS
after, browser. raw/after/ru-live-fx-000.png, ru-live-fx-110.png, ru-live-fx-185.png и ru-live-fx-pause.png, аналогичные EN и history. На 2× смещение вправо 14.22 px, в английском бою влево на столько же. На паузе, reduced motion и 8× анимация отключена. read.mjs проверяет остановку на 2500 мс и ещё три переключения по 1000 мс. raw/browser.log, тесты 6–11 проверяют 49+1 мс на каждом шаге при 8× с настройками раннера, один интервал после продолжения и его удаление при Escape. Расчёт, useReplay и константы не менялись.

## AC4 PASS
before, after, browser. raw/before/ru-live-348-125.png и raw/after/ru-live-348-125.png, en-history-348-125.png, ru-history-long.png и ru-history-long-controls.png. В gallery.html все пять размеров, обе локали и масштабы. Проверены hit test шести целей и их размеры, после первого просмотра снято ограничение ширины строки паузы. raw/journal/375-empty.png, 375-ru-loading.png, 375-ru-retry.png, 375-en-unavailable.png, 1440-en-replay.png и raw/arena/retry.png. Возврат и фокус после Escape, browser Back и Telegram Back, касание и клавиатура в raw/browser.log.

## AC5 PASS
unit, after, classic, browser. raw/unit.log 684/684, raw/ordinary.log, raw/after-build.log, raw/isolation.log, raw/classic.log 8/8, raw/classic/ru-forceFallback.png, raw/browser.log 13/13 без retries, raw/smoke/en-arena-390-844-100.png. Зарегистрированные home-field-arena, home-field-journal, home-field-surfaces. Закрытая сборка дала предупреждение размера чанков. Без query и challenge.

## AC6 PASS
before, after, classic, browser, python3 "$f/verify.py" --gallery --freeze. В raw/gallery.html 292 пары PNG+JSON, raw/bundles.sha256 и raw/reviewed.sha256 для сверки от корня. Передача в handoff.md. Внешнее решение по этому набору отдельно в verdict.json, сам вердикт и манифест не входят в собственный хеш.
