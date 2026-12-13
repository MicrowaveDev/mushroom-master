# #11 · H18.0 · повторная передача после AC2

Проверена совместная копия /tmp/mb-hub.MQjJJUR0/mushroom-master. База 7e78cc9a0c614119cb195daa85aac42b56897d03, ядро 7b832090a98b0f5f401b92b90a02312eef62e869. Прежний PASS относится к изолированной версии. Для интеграции использовать новый [вердикт](verdict.json), [сравнение AC2](raw/gallery.html#ac2), [контракт и карту](../../../docs/woodland-surfaces.md), [проверки](evidence.md) и [диагностику](problems.md).

Изменение после CHANGES ограничено геометрией кнопки рюкзака в web/src/home-field/woodland-surfaces.css, проверкой текста в tests/game/woodland-surfaces.js и материалами задачи. Тест зарегистрирован через tests/game/home-field-surfaces.spec.js. При переносе H18.0 учитывать также docs/woodland-surfaces.md. Соседние field-hud.css и woodland-type.css с двумя импортами оставлены в точности как переданы координатором. Сначала woodland-surfaces.css, затем field-hud.css. Не заменять их файлами из старой копии. После интеграции с origin проверить raw/combined.sha256. Любое расхождение требует сверки затронутых сценариев.

## Проверка из корня Mushroom

```bash
f=.agent/tasks/ui-h18.0
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/combined.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
```

raw/bundles.sha256 относится к index.html, assets и fonts обеих локальных сборок. В git передать материалы задачи с raw/.gitignore и raw/reviewed.sha256. Сохранить локально весь raw. Только для диагностики в tmp/h18-pre-fix сохранён предварительный совместный after. В коммит не включать tmp, dist, SQLite, галерею и кадры.

## Воспроизведение

Использовать отдельную чистую копию с зависимостями, браузером Puppeteer, без .env, со свободными портами 4618, 4718, 4818. Не перезаписывать принятые доказательства. Для запуска в новой копии взять скрипты и тесты, raw/.gitignore, raw/change/ и raw/backpack-failure.log для исторического сравнения. До подключения обоих стилей на базе 7e78cc9 можно воспроизвести before. В текущей проверке before взят из первой сессии H18.0. Затем использовать точный состав raw/combined.sha256.

```bash
f=.agent/tasks/ui-h18.0
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" before
# Здесь подключить совместные стили.
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" after
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" browser
python3 "$f/verify.py" --gallery
```

Для отдельного повтора модульных тестов использовать bash "$f/run.sh" unit. В этом проходе переиспользован raw/unit-isolated.log исходной проверки H18.0. Изменения касаются только CSS, браузерных проверок и доказательств. В after используется закрытая сборка с собственным Express и SQLite. Новый зарегистрированный E2E работает на home-field-test с подстановкой enabled в bootstrap. Оба проверяют отсутствие query. Регрессии прошлых этапов используют также локальный playground и пишут кадры только в одноразовую копию. Бои могут различаться.

Публикация и сверка с origin остаются у координатора. Полная C2 после C1, A1/B1/C1 здесь не запускались. Планы, ядро и правила игры не менялись. Telegram и 125% имитированы. Полный E2E относится к H24. Физический клиент, провайдеры, дневной лимит, исследование с новичками, B3 и #12 за рамками.

Сверка опубликованного HUD проведена только на чтение по локальному ref 1ec4be5. Из web, app и tests между 7e78cc9 и 1ec4be5 поменялись только field-hud.css и woodland-type.css. Первый совпадает побайтово. Добавление первой строки @import './woodland-surfaces.css' с завершающей точкой с запятой к версии woodland-type.css из 1ec4be5 даёт побайтовое совпадение с проверенной копией. Хеши в raw/hud-origin.log в таком же порядке. Ветка осталась на 7e78cc9.
