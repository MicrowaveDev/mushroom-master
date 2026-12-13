# C1 · #11 · журнал и сезон

Локальный кандидат в /tmp/mb-ui.rLPkL802/C1 на main fc4838e74dbf3055a372c818a21ec593c05d7158 с ядром 7b832090a98b0f5f401b92b90a02312eef62e869. До изменений снят 7012552. После исходных кадров по поручению координатора выполнен fast-forward на UI-C2-entry fc4838e. Отличия включают меню, HUD и превью магазина. Пересечений с файлами C1 нет. Новый вход в журнал через прежний пункт, выход и возврат проверены вместе с меню. Сверить [галерею](raw/gallery.html), [проверки](evidence.md), [диагностику](problems.md), [вердикт](verdict.json).

## Перенос

- web/src/home-field/FieldJournal.js, field-journal.css и journal-copy.js в том же каталоге.
- tests/game/home-field-journal.spec.js и tests/game/journal-copy.test.js.
- .agent/tasks/ui-c1/ с raw/.gitignore и raw/reviewed.sha256. Остальное в raw оставить на машине. Не переносить tmp, SQLite, web/dist и снимки вспомогательных сценариев. Коммит и push у координатора. Планы не менялись.

## AC5 · B2

К B2 после B1 и приёмки C1 переходят JournalLayout и ветвь playback компонента JournalDetail в FieldJournal.js, включая речь, журнал событий, рюкзаки, скорость и ReplayScreen. C1 затрагивает в JournalDetail только порядок имени и исхода внутри слота RunSummaryScreen для record. Не переносить эти стили на .journal-duel. В B2 сохранить возврат к раунду, затем к фильтру и позиции истории, выход Home без наград и продолжения. Сверять с активной ареной на одном наборе данных. Никакая следующая сессия здесь не запущена.

## Проверка из корня

```sh
f=.agent/tasks/ui-c1
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
```

Для пересъёмки использовать отдельную копию с зависимостями и Puppeteer, без .env и без результатов raw. Взять скрипты задачи. Запустить before на 7012552, затем остальные на fc4838e с файлами C1. Выполнять в одноразовой копии, общие Playwright-сценарии пишут в свои стандартные каталоги. Для новой фиксации нужны также документы задачи. Проверенный список не перезаписывать.

```sh
f=.agent/tasks/ui-c1
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" before
# после перехода к кандидату
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" after
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" unit
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" browser
find web/dist/assets tmp/closed-pilot/dist/assets -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/bundles.sha256"
python3 "$f/verify.py" --gallery --freeze
```

Закрытая сборка на порту 4821, E2E на 4621 и 4721. Снимки могут отличаться датой, рандомным боем и позой героя. Проверки локальные. Telegram Back, insets и увеличение текста эмулированы. Полный E2E, физический клиент, реальные провайдеры, исследование с новичками и лимит не проверялись. Нет запуска, оплат, выдач, покупок, приглашений или изменений правил.
