# C3 · Отряд · #11

Рабочая копия /tmp/mb-ui.rLPkL802/C3 на main 762a44e329ea73b6ad1eb026b16fccfe6ba03e3e, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. Вход после [PASS C2](../ui-c2/verdict.json). [Галерея](raw/gallery.html), [сводка](evidence.md), [диагностика](problems.md), [вердикт](verdict.json).

## Передача координатору

Перенести web/src/home-field/FieldSquad.js, web/src/home-field/field-squad.css, web/src/home-field/squad-copy.js, tests/game/home-field-squad.spec.js и .agent/tasks/ui-c3/ с raw/.gitignore и raw/reviewed.sha256. Остальное содержимое raw оставить локально. Сборки, БД, tmp и test-results не переносить. Планы, коммит и публикация у координатора. При интеграции сверить хеши и повторить затронутые сценарии.

## AC5 · C5 и A4 + C4

- C5 сохраняет кнопку field-squad в .field-dock на поляне. Открывает одну FieldWindow, начальный фокус на выходе. Внутри поле скрывает управление. Вложенная страница сохраняет смонтированный squad через v-show. При возврате восстановить фокус сначала на squad-skins, затем на field-squad. Не менять идентичность узла origin или ключ page.token. Клавиатура, история и Telegram Back снимают по одному уровню. Первый выбор до начала игры также использует FieldSquad с firstPick.
- A4 сохраняет независимый вход в примерку обликов. FieldSquad посылает skins(hero.id, event.currentTarget), FieldPage передаёт оба аргумента, FieldWindow вызывает open('skins', origin, id). page.entry содержит ID просматриваемого героя, который может отличаться от activeCharacterId. Читать progression[id].portraits и activePortrait именно для этого ID. Без подтверждения нет записи. При подтверждении разрешён только unlocked, отличный от надетого. switchPortrait({ mushroomId, portraitId }) остаётся отдельным от saveCharacter. Успех возвращает в тот же отряд, ошибка допускает явный повтор. Смена рамки профиля не должна менять облик, бойца и выбор в отряде. Не связывать этот стек с входом в магазин из меню или кошелька.
- Фрагмент для docs/user-flows.md, H4. “Open Squad from the bottom panel. The check marks the current fighter and the gold ring follows the preview. The preview names the current fighter even when no Classic warning is needed. Captures for C3 live in .agent/tasks/ui-c3/raw/gallery.html. A standalone squad test writes to tmp/squad-frames unless SQUAD_CAPTURE_DIR is set.”

## Воспроизведение из корня Mushroom

Проверка готовой копии без перезаписи данных

```sh
f=.agent/tasks/ui-c3
python3 "$f/verify.py"
python3 "$f/rings.py"
for name in before source bundles reviewed; do shasum -a 256 -c "$f/raw/$name.sha256" || exit 1; done
git diff --check
```

Для пересъёмки нужна отдельная чистая копия с зависимостями, Puppeteer, Python с Pillow, core, без .env и без предыдущих raw кроме .gitignore. Для before взять исходную базу 762a44e и core ffd5d2f, добавить только скрипты проверки и spec. Перед builds на той же базе добавить реализацию и тест. Изолированные порты 4623, 4723, 4823. Примеры и команды относятся к локальным тестовым профилям.

```sh
f=.agent/tasks/ui-c3
for job in baseline before; do env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" "$job" || exit 1; done
find "$f/raw/before" -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/before.sha256"
# Применить файлы C3 на интеграционной базе.
shasum -a 256 web/src/home-field/FieldSquad.js web/src/home-field/field-squad.css web/src/home-field/squad-copy.js tests/game/home-field-squad.spec.js > "$f/raw/source.sha256"
for job in builds after browser unit; do env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" "$job" || exit 1; done
find web/dist/assets tmp/closed-pilot/dist/assets tmp/playwright-4723/dist/assets -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/bundles.sha256"
python3 "$f/rings.py" > "$f/raw/rings.log" && python3 "$f/verify.py" --gallery --freeze
```

Идентификаторы, время, поза на поляне и порядок сетевых ответов могут отличаться. Проверка локальная. Полный E2E остаётся H24. Физический Telegram, провайдеры, исследование с новичками, дневной лимит и запуск не проверялись. Без платежей, приглашений, выдачи A/B или изменений правил. Следующие сессии не запускались.

## Стык с витриной 762a44e

Прежний набор на 77baa51 сохранён вместе с исходниками и сборками в tmp/c3-77baa51. Хеши проверяются из этого каталога. В текущей галерее и до, и после сняты на 762a44e с ffd5d2f. Актуальны только результаты интеграции. Папку tmp не публиковать.

- AC1. Имя активного бойца остаётся при просмотре другого независимо от предупреждения. Проверка без предупреждения синтетическая, так как поле пока поддерживает только Тхаллу. См. notes.test.js и raw/notes.log. На 348 две строки по три портрета, 46×46 px и зазор 14 px. С искусственно длинным именем при 125% требуется внутренняя прокрутка на 86 px. Обычные имена помещаются.
- AC2–AC3. FieldCatalog открывает примерку полученного облика с подсказкой об отряде. Проверять shop → preview → shop → menu → поле → squad → skins. В тестовой SQLite подготовлен полученный облик без экипировки. Только в отряде он надевается без новой покупки. После перезагрузки в магазине видна отметка, активный герой и баланс сохранены. См. raw/browser/390-catalog-owned.png и raw/browser/390-catalog-equipped.png. A4+C4 сохраняет разделение shop, preview, checkout и squad, skins. Покупка в витрине остаётся отдельным сценарием владельца каталога.
- AC4. run.sh builds проверяет разделение ресурсов через .agent/tasks/field-catalog/check-build.mjs. tmp/catalog-pilot указывает на локальную tmp/closed-pilot. Проверка стыка входит в зарегистрированный home-field-squad.spec.js без query. Реальные платежи и операции с рамками не запускались.

Итог 762a44e. Сборки Classic и closed-pilot прошли, 8/8 Classic и откат, 18/18 E2E без повторов, 2/2 проверки подсказки, 252 пары PNG/JSON, 122 кольца. Первый game:test 681/682 из-за HTTP 401 вместо 404 в http-hardening.test.js:127. Отдельно 4/4 и на полном повторе 682/682 без правок. Причина первого сбоя неизвестна. См. problems.md.
