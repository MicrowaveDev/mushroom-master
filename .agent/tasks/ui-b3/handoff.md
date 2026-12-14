# #11 · B3 · передача координатору
Проверка из /tmp/mb-ui.rLPkL802/B3, main 6196c09a754ee19f91bd7a48e80b572956bfb12b, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. [Галерея](raw/gallery.html), [проверки](evidence.md), [манифест](raw/reviewed.sha256), [ревью](verdict.json).

Перенести web/src/home-field/ArenaStage.js, web/src/home-field/arena.css, tests/game/home-field-arena.spec.js, tests/game/home-field-journal.spec.js и .agent/tasks/ui-b3/ с raw/.gitignore и raw/reviewed.sha256. Остальное содержимое raw сохранить локально. Не переносить tmp, dist, БД и результаты раннера. Планы, ядро, общие файлы, компоненты магазина и других окон не менялись. Коммит и push выполняет координатор.

Строка события ставит показ на паузу и возобновляет его касанием или Enter/Space. При возобновлении начинается штатный интервал выбранной скорости. Состояние таймера общее с владельцем маршрута. Стрелка и фактический урон находятся над целью напротив реплики. При эффективных 8× и выше остаются данные текущего кадра без анимации и всплывающей стопки. Журнал хранит полные строки. Для будущего обновления Flow B и истории передать координатору эти изменения. Для B4 сохранить доступ к строке события. Следующие сессии не запускались.

## Сверка в текущем клоне
Из корня Mushroom выполнить команды
```sh
f=.agent/tasks/ui-b3
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
```

## Воспроизведение
В новой изолированной копии с зависимостями и Chromium Puppeteer, без .env и замороженного raw, порты 4633/4733/4833. Взять служебные файлы задачи на базу 6196c09. Перед after добавить четыре файла кандидата. Реальные локальные бои рандомизированы, сравнение проводится внутри одной записи и локали. Визуальный ряд движения фиксирует CSS через Web Animations на 0/110/185 мс. Это управляемые кадры, FPS не измерялся.
```sh
f=.agent/tasks/ui-b3
mkdir -p tmp "$f/raw"
env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" before
# Добавить кандидат
for job in after classic unit browser; do
  env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" "$job" || exit 1
done
mv tmp/arena-frames "$f/raw/arena"
mv tmp/b3-journal "$f/raw/journal"
mv tmp/h18-e2e "$f/raw/smoke"
find web/dist/assets tmp/closed-pilot/dist/assets -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/bundles.sha256"
python3 "$f/verify.py" --gallery --freeze
```
Только локальный пилот. Длинные строки могут потребовать прокрутки. Telegram, touch, увеличение и reduced motion эмулированы в Chromium. Физический клиент, публичный запуск, полный набор H24, провайдеры, дневной лимит и исследование с новичками вне приёмки. В E2E исключён challenge, повторные попытки отключены.

После первого CHANGES добавлены отдельные строки для урона и ранее полученного оглушения. См. [проблема и исправление](problems.md), [первое ревью](review-1.json). Архив первой проверки в raw/change не нужен для повторного запуска. В актуальном raw/reviewed.sha256 он также защищён хешами.
