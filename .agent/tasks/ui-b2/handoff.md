# B2 · #11 · передача координатору и B3

Клон /tmp/mb-ui.rLPkL802/B2. Исходные кадры на 77baa51. До приёмки выполнен fast-forward до 762a44e329ea73b6ad1eb026b16fccfe6ba03e3e с витриной. Core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. Коммит и push остаются координатору. [Галерея](raw/gallery.html), [проверки](evidence.md), [диагностика](problems.md), [хеши](raw/reviewed.sha256), [вердикт](verdict.json).

## Перенос

- web/src/home-field/Arena.js, ArenaStage.js (новый), arena.css и FieldJournal.js.
- tests/game/home-field-arena.spec.js и tests/game/home-field-journal.spec.js.
- .agent/tasks/ui-b2/ кроме содержимого raw, откуда взять только .gitignore и reviewed.sha256. Полный raw оставить локально. Не переносить tmp, SQLite, dist, результаты раннера. woodland-surfaces.js проверен с фиксацией времени до Ready, изменений не требует. ReplayScreen, main, награды, ядро, планы и общие документы не изменены.

## B3

Точка подключения — ArenaStage.js, слот существующего ReplayDuel и .journal-duel.arena-stage для обоих маршрутов. Источник — replayView, индекс на data-replay-index. Не вычислять урон из значений предметов. При step_start остаётся предыдущая содержательная строка, в раскрытом журнале видна выбранная запись. Эту логику витрины перенесли в Stage вместе с панелями. Выбранная скорость сохраняет спокойное оформление. Пока отображается исходная анимация портретов. Сохранить независимый трек реплики, высоту подписей и привязку эффектов к изображению, запас под хвостик и движение. Статус между действиями берётся из side.stunned. При нуле HP успешный бросок на оглушение не означает применённый статус. При 8× не копить всплывающие сообщения, хранить историю целиком. Пауза и динамика относятся к B3. Не менять таймер расчёта. Никакой следующей сессии не запускали.

## Фрагмент для владельца требований и flows

Req 13-E / Flow B and history, closed pilot. The speaking fighter has a dedicated row above the opaque portrait, with the tail clear of the image and face. The name and HP share the lower edge of the card. The event follows the fighters’ left/right order and points to the target. Show resolved damage, remaining HP and applicable block or stun. Keep the last meaningful event across step markers. The open log follows selection. Journal playback uses the same stage, with Back to the round and filtered list, Home on completion, no rewards or continuation. Classic retains its existing in-image bubble contract.

## Проверка в сохранённой копии

Из корня выполнить только чтение.

```sh
f=.agent/tasks/ui-b2
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
```

Для пересъёмки нужна отдельная чистая копия с зависимостями и Puppeteer, без .env и результатов raw. Сначала на 77baa51 только с утилитами задачи выполнить before. Затем на 762a44e с файлами B2 выполнить остальные команды. Порты 4632, 4732 и 4832. Не переиспользовать принятые кадры. Рандомные противники и события меняются между запусками. Исторические логи диагностических прогонов отдельные.

```sh
f=.agent/tasks/ui-b2
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" before
# После перехода на кандидат
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" after
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" classic
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" unit
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" browser
mv tmp/arena-frames "$f/raw/arena"
mv tmp/b2-journal tmp/journal-first
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" journal
mv tmp/b2-journal "$f/raw/journal"
mv tmp/h18-e2e "$f/raw/smoke"
find web/dist/assets tmp/closed-pilot/dist/assets -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/bundles.sha256"
python3 "$f/verify.py" --gallery --freeze
```

Локальный закрытый пилот. При искусственном четырёхкратном удлинении текста доступна прокрутка к управлению. Touch, Telegram Back, insets, увеличение и reduced motion эмулированы в Chromium. Физический Telegram, полный E2E H24, реальные провайдеры, исследование с новичками и дневной лимит не проверялись. Приглашения исключены через local.cjs. Без публикации, платежей или выдач игрокам.
