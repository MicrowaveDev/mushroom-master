# #11 · H24 · Передача координатору

Только приёмка в /tmp/mb-ui.rLPkL802/H24 на main 641410c97dd9fd7c46e6ecfec35ef43e86bb5cd8, продукт 279d8c5, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. Проверенные H23, H13-recheck, A5, B5-recheck, C6 и контракт H18.0 использованы для сверки. Код продукта, ядро, тесты, правила, планы и галереи этапов сохранены.

[Критерии](spec.md) · [Итоги по AC](evidence.md) · [Машинный отчёт](evidence.json) · [Перечень тестов](tests.json) · [Диагностика](problems.md) · [Локальная галерея](raw/gallery.html) · [Независимое решение](verdict.json)

## Проверить в H24 из корня игры

```bash
f=.agent/tasks/ui-h24
python3 "$f/verify.py" --sqlite
shasum -a 256 -c "$f/raw/reviewed.sha256"
shasum -a 256 -c "$f/raw/bundles.sha256"
git diff --check
git status --short --untracked-files=all
git -C vendor/backpack-game-core status --short
```

## Воспроизведение

В новой изолированной копии этих SHA с теми же зависимостями и портами, без .env, без сохранённых raw и tmp. Узнать версии из raw/versions.txt. Нужны Python с Pillow, Chromium Puppeteer, sqlite3 и APFS для cp -c. Материалы grass-family/latest и исходники изображений для art.sh доступны только для чтения по путям на этой машине. Не запускать в принятом пакете. Перед повтором в новой копии брать только скрипты и спецификацию H24, включить raw/.gitignore. Сохранить команды и коды в raw/jobs.txt и raw/pilot-jobs.txt. Проверять коды, поскольку сбор логов продолжается и при ошибках.

```bash
f=.agent/tasks/ui-h24
r="$f/raw"
mkdir -p "$r" tmp
qa_h24() { env -i PATH="$PATH" HOME="$HOME" bash "$f/$1.sh" "${@:2}"; }
for step in test repeat core builds; do qa_h24 run "$step"; done
qa_h24 art
for step in full camera candidate playground screens; do qa_h24 run "$step"; done
qa_h24 pilot classic before after empty stress windows victory live devices recap loading
env -i PATH="$PATH" HOME="$HOME" node "$f/cold.mjs" >"$r/cold.log" 2>&1
for step in extra transition decode; do qa_h24 "$step"; done
env -i PATH="$PATH" HOME="$HOME" node "$f/menu.mjs" >"$r/menu.log" 2>&1
grep -E '  (app|tests|web|docs)/' .agent/tasks/ui-h23/raw/reviewed.sha256 >"$r/h23.sha256"
shasum -a 256 -c "$r/h23.sha256" >"$r/h23.log"
python3 "$f/index.py"
python3 "$f/verify.py" --gallery --sqlite
node "$f/gallery-check.mjs"
```

В этом проходе тесты Node выполнены до серверов. После сборок часть локальных проверок 4864 шла одновременно с E2E на 4664/4764 с разными SQLite. 4864 освобождался на время штатной проверки рамок. Для воспроизведения команды приведены последовательно. Временные базы field-f из tmp перенесены в raw/db. Материалы H24 не требуют запуска старых задач. pilot.sh адаптирует только пути и порт проверяющих скриптов. До и после — контрольный и восстановленный пути на одном SHA. Строгая проверка зафиксированной выборки рассчитана на эти артефакты. Случайные результаты, времена загрузки, идентификаторы и список незагруженных на промежуточном кадре изображений могут меняться.

## Границы решения

Холодный вход с задержкой друзей может показать кликабельный Classic. См. AC6 и problems.md. Риск известен с H13. При задержке bootstrap и замедлении сети в проведённой серии этот эффект не наблюдался. На 348×620 при 125% для части действий нужна прокрутка. Победное завершение ускорено локальными данными. Проверка на физическом Telegram, PostgreSQL, реальных провайдерах, с пятью новичками и решение по дневному лимиту остаются отдельными условиями. Доступность A/B, цена и дополнительные окна не утверждались. Допуска к расширению аудитории нет.

После независимого PASS переносить только [перечисленные файлы](transfer.txt). Объёмные материалы, stage, раздачи, tmp, базы и прочий raw оставить локально. Манифест проверять в этой копии, он включает исходники, проверяющие скрипты и локальные доказательства. Сам список и последующее независимое решение в него не включены. Публикует только координатор. При CHANGES вернуть замечания H23 и повторить затронутые проверки на новом SHA. Другие сессии не запускались.
