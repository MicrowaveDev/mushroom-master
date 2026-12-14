# UI-C5 · #11 · передача координатору

Проверяемая копия /tmp/mb-ui.rLPkL802/C5, main 6196c09a754ee19f91bd7a48e80b572956bfb12b и core ffd5d2f. C3 уже принят. Только закрытый пилот. После переноса сопоставить файлы с raw/reviewed.sha256 и повторить затронутые сценарии при расхождении. Коммит и публикация у координатора. Далее совместная проверка в C6 после остальных зависимостей.

- AC1. web/src/home-field/FieldCommunity.js и web/src/home-field/field-community.css. Стабильная высота окна с вкладками, общие оси и шрифты. На 125% возможна внутренняя прокрутка. Сохранились названия кодов и приоритет ответа на входящий вызов.
- AC2. Маршруты и панель В не менялись. Прямой вход по колокольчику остаётся без вкладок. После повтора фокус возвращается на выбранную вкладку или выход.
- AC3. На время записи форма недоступна для изменений. Результат виден у кнопки, ошибка локализована внутри настроек. Сохранение и повторный вход через локальную SQLite. Мобильное управление остаётся на устройстве.
- AC4–AC5. tests/game/home-field-community-pilot.spec.js выбирается штатным testMatch. Дополнительно к нему проверен dist без query. См. [доказательства](evidence.md), [галерею](raw/gallery.html), [диагностику](problems.md), [ревью](verdict.json).

Перенести три указанных файла и .agent/tasks/ui-c5/{spec.md,problems.md,evidence.md,evidence.json,handoff.md,verdict.json,run.sh,read.mjs,classic.mjs,verify.py,raw/.gitignore,raw/reviewed.sha256}. Остальной raw сохранить локально. Проверять из корня игры.

```sh
f=.agent/tasks/ui-c5
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
git diff --check
```

Воспроизведение в чистой одноразовой копии без .env, с зависимостями и пустым raw. Сначала на базе без изменений продукта, затем с тремя переданными файлами. Выделены 4625, 4725 и 4825. Не запускать поверх зафиксированных доказательств.

```sh
f=.agent/tasks/ui-c5
for step in baseline before; do env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" "$step" || exit; done
# Подключить изменения C5
for step in builds after browser unit; do env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" "$step" || exit; done
python3 "$f/verify.py" --gallery
```

Телеграм и системные отступы эмулированы в Chromium. Данные длинных списков, истории и входящего вызова подставлены на чтении. Старый H6 с отправкой приглашений и query, полный E2E, физическое устройство, покупки и запуск не проверялись. Временные файлы, SQLite и dist не переносить.
