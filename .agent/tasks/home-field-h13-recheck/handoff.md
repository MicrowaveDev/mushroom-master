# H13-recheck · #11 · Передача координатору

Только локальная повторная приёмка Mushroom 5156b0ccf85b1036bb212ee7d37280fb003a79cb с core 7b832090a98b0f5f401b92b90a02312eef62e869 (#25). Новых изменений приложения, ядра, зарегистрированных спецификаций, маршрутов и правил нет. Предыдущий [H13](../home-field-h13/handoff.md) остаётся историческим. Сверять [доказательства](evidence.md) и [решение](verdict.json) именно этого каталога.

## Где смотреть

Открыть [локальную галерею](gallery.html) с соседним raw. Восемь разделов, фильтр ширины, оригинал по нажатию на кадр, JSON под ним. Сначала смотреть JSON. Всего 150 пар закрытого пилота. В [375](raw/gallery/375/), [390](raw/gallery/390/) и [1440](raw/gallery/1440/) по 38 пар основного маршрута с SHA-256, URL без query, starts и fields. В pick-* и squad-* все шесть бойцов, геометрия и основное действие. После recap и home смотреть history → record → playback → again → returned. В gallery нет синтетической подмены кадров.

- P1 в [h12-fix](raw/h12-fix/) под префиксами pilot- и ordinary- с шириной и языком. normal → bootstrap503 → retry, summary503 → summary. [Повтор и переходы](raw/h12-fix.log), [отмена, 401, logout и другая вкладка](raw/sessions.log).
- P2 и P3 в [h6-fix](raw/h6-fix/) на 375, 390, 1280 и 1440. friends → settled → home, placement → selection → restored → placed. При самом раннем открытии Friends фон может остаться однотонным до закрытия окна. На 375 для Skip после размещения прокрутить мастерскую. Фильтры галереи показывают три основных размера. 1280 и ordinary проверять отдельно.
- [Стекло и клавиатура H3a](raw/glass/), [движение](raw/screenshots/) desktop и mobile, walk0–5 и depth-*. В raw/final/tasks/home-field-h*/raw/ дополнительные RU/EN, отступы Telegram и повороты. Вложенные пути с именами старых этапов относятся к свежему запуску.

## Сверка выдачи из корня Mushroom

| Список SHA-256 | Файлы | SHA-256 самого списка |
|---|---:|---|
| [Закрытый](raw/build.sha256) | 700 | 33d0766ddb4b9ab4aa18b9c41b47aacac31ce99495c591736a4db9cbc6a8f3ad |
| [Обычный](raw/ordinary.sha256) | 695 | cad195b3de094b413f17818eecf557365b7cc76127d229f2e6d52817d477a470 |
| [HTTP от корня закрытого dist](pilot.sha256) | 234 | 4f09c0f3fde08472077311ba31e8eebaa3a028b8dd76873ce08d5d6c42441b38 |

`node .agent/tasks/home-field-h13-recheck/verify-local.mjs http://127.0.0.1:PORT` с портом собственной раздачи без завершающего слеша. Только loopback, без API, учётных данных и редиректов. Без аргумента поднимает эфемерный порт из tmp/closed-pilot/dist. Проверена собственная копия, [served.log](raw/served.log). Порты 4395 и 3395 не использовались. Контрольные файлы index.html cffe3ea3…, assets/mountField-SgyCxwn5.js eb341941…, home-field/atlases/main.json bc3b3cc6…, лист B3 4a55ad50…. Проверить также /home без query, home_field_v1 и 6472ee60.

HTTP-проверка сопоставляет перечисленные файлы. Проверять backend и лишние файлы отдельно. Полные локальные списки включают .DS_Store и 465 JPG gacha-plan/e2e_gacha_season, уже находившиеся в игнорируемой локальной статике. В H13 и G7 тот же набор. Не распространять содержимое такой папки. Для раздачи подготовить чистый пакет и сверить файлы HTTP, любые изменения байтов игры требуют повторной проверки. Ни логи, ни кадры с локальными тестовыми идентификаторами не включены в git.

## Воспроизведение

macOS, APFS, установленные зависимости и Chromium Puppeteer. В отдельной копии с той же ревизией и архивами G7–H13 включая обе правки, локальным grass-family/latest, этой папкой скриптов и пустым raw H13-recheck. Старые материалы и текущую проверенную папку не перезаписывать. Все команды из корня Mushroom. Подготовка запускает production validator, обычную и закрытую сборки, production validator --closed-pilot, статический HTTP и контроль G7. dev вызывает npm run game:start с тестовым входом и /home?field=1. В основном пилоте нет флагов.

```bash
f=.agent/tasks/home-field-h13-recheck
r=$f/raw
qa_h13() { env -i PATH="$PATH" HOME="$HOME" bash "$f/$1" "${@:2}"; }
qa_h13 prepare.sh
w=$(cat "$r/build.root")
qa_h13 final.sh & full=$!
qa_h13 run.sh unit && qa_h13 optins.sh && qa_h13 community.sh
qa_h13 measure.sh paired
cp "$w/$r/paired.json" "$r/paired-loaded.json"
mv "$r/paired.log" "$r/paired-loaded.log"
qa_h13 measure.sh dev pilot network long probe depth disposal
qa_h13 fixes.sh
qa_h13 measure.sh sessions journey reselect decode pending-home loading
qa_h13 glass.sh
qa_h13 previous.sh
wait "$full"
qa_h13 measure.sh paired
qa_h13 finish.sh
qa_h13 repeat.sh
```

Во время записи первые проверки шли параллельно с полным E2E в независимых SQLite. Время и случайные игровые результаты меняются. Перед последним paired остановить другие проверки. Для регенерации галереи нужны journey и fixes.sh, для движения probe и depth. measure.sh использует исходники G7 с текущими селекторами, одним bootstrap после выхода, учётом декора H12 и путями новой копии. fixes.sh исполняет принятые сценарии H12-fix и H6-fix в копии, заменяя только проверку пути изоляции. Отдельный sessions.mjs запускает неизменённые session-recovery.spec.js на байтах обоих dist. community.sh добавляет диагностику в тест только внутри копии. Все рабочие каталоги, кроме сохранённого build.root для замеров, удаляются при выходе. После сверки build.root, префикса /tmp/h13r. и внутреннего списка build.sha256 удалить только свою копию. До запуска нужно иметь достаточно места под одноразовые данные. При сбое сохранить лог и продолжить независимые этапы.

В текущем пакете для чтения доступны `python3 "$f/inputs.py"`, `python3 "$f/proof.py"`, `python3 "$f/performance.py"`, `shasum -a 256 -c "$r/reviewed.sha256"`. verdict.json вне собственного манифеста. Изменение любого проверенного байта требует обновить материалы и ревью. Журнал и публикация у координатора.

## Отдельная приёмка

Для реальных Telegram iOS и Android на согласованной закрытой HTTPS-раздаче с проверенным билдом использовать [форму устройства](../home-field-f-recheck/device-form.md). Зафиксировать устройство, ОС, WebView, холодный и тёплый вход, смену сети и повтор, Back, фон, отступы и ориентации, 20 смен размера, первый и второй забег, журнал, подсказки, 10 возвратов, память процесса, слушатели и текстуры после Classic. Замерить 30 секунд движения с целями 60 FPS на эталоне и 30 на слабом устройстве. Не собирать ключи или initData. Отдельны платежи и провайдеры, настоящая внешняя авторизация, [пять самостоятельных новичков](../home-field-g6/novices.md), решение 15-D при лимите, #12 и человеческое согласование B3. Локальная проверка не разрешает расширять пилот.
