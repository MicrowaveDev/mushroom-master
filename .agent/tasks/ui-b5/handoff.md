# B5 · #11 · CHANGES

Координатору передать [два воспроизведения](problems.md), [проверки](evidence.md), [галерею](raw/gallery.html), [манифест](raw/reviewed.sha256) и [решение](verdict.json). База main f77a32e4466c3d4f179c72b3f8e95823a50e932d, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. B1–4 и H18.0 на базе. Только .agent/tasks/ui-b5/ в /tmp/mb-ui.rLPkL802/B5. До исправлений владельцев и повторного независимого ревью PASS не ставить. Не публиковалось, новые сессии не запускались.

Из корня этой копии (SQLite привязана к локальному tmp)
```sh
f=.agent/tasks/ui-b5
python3 "$f/verify.py" --sqlite
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
git status --short --untracked-files=all
```
Успех verify означает воспроизведение результатов, включая оба дефекта. На исправленной сборке заменить ожидания 409 и пустой иллюстрации положительными проверками до повторного ревью.

## Воспроизведение

Только в новой изолированной копии на той же базе с зависимостями, Chromium Puppeteer, sqlite3 и без .env. Взять служебные файлы задачи без старых raw. Порты 4635/4735/4835 свободны. Бои случайны. Выполнять из корня игры, оригиналы не перезаписывать.
```sh
f=.agent/tasks/ui-b5
mkdir -p tmp "$f/raw"
for step in builds unit browser classic before after; do
  env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" "$step" || exit 1
done
mv tmp/arena-frames tmp/journal-frames "$f/raw/"
patch -s -o "$f/direct.mjs" "$f/read.mjs" < "$f/direct.patch"
mkdir "$f/raw/direct"
env -i HOME="$HOME" PATH="$PATH" node "$f/direct.mjs" after "$PWD/$f/raw/direct" > "$f/raw/direct.log" 2>&1 || exit 1
find web/dist/assets tmp/closed-pilot/dist/assets -type f | LC_ALL=C sort | xargs shasum -a 256 > "$f/raw/bundles.sha256"
python3 "$f/verify.py" --sqlite --gallery
```
Для direct сохранена разница с первой версией стенда. Применяется только к read.mjs с выводом в новый файл. Отдельный проход с двумя тестовыми предложениями, без обновления итогов, порт 4835. Основная матрица использует пять предложений и обновление перед повтором. Для диагностики ожидания заменить inspectArt на ожидание видимости .recap-chibi с тайм-аутом 10000 мс при первом открытии.

При передаче отчёта выбирать только spec.md, problems.md, evidence.md, evidence.json, handoff.md, verdict.json, run.sh, local.cjs, read.mjs, classic.mjs, direct.patch, verify.py, .gitignore и raw/{.gitignore,reviewed.sha256}. Тяжёлые материалы, временные диагностические файлы b5-debug, БД, dist и tmp остаются локально. Планы, ядро, продукт, общие тесты без правок. Публикация остаётся координатору. Ограничения в evidence.md.
