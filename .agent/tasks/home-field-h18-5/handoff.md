# #11 · H18.5 / A5

Проверена локальная копия /tmp/mb-ui.rLPkL802/A5 на main 878a4da5342713d12a342fb8499f5e4dc33423f4, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. После H18.0, A3 и A4/C4. Изменения только в .agent/tasks/home-field-h18-5/. [Критерии](spec.md), [проверки и воспроизведение](evidence.md), [галерея](raw/gallery.html), [первые прогоны](problems.md), [независимое решение](verdict.json).

Проверить из корня A5 перед переносом

```sh
f=.agent/tasks/home-field-h18-5
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
git diff --check
```

Перенос координатором только после PASS. В каталоге задачи передать spec.md, problems.md, evidence.md, evidence.json, handoff.md, verdict.json, run.sh, local.cjs, live.mjs, classic.mjs, devices.mjs, recap.mjs, verify.py, raw/.gitignore и raw/reviewed.sha256. Остальное raw сохранить локально вместе со сборками, включая tmp/catalog-pilot → closed-pilot. При смене базы повторить затронутые сценарии. Общие файлы, продукт, планы и ядро не менялись.

В закрытом каталоге C бесплатна, A/B только для примерки. Проверенные цены относятся исключительно к синтетическим предложениям. Стоимость, способ выдачи A/B и дополнительные окна остаются решениями пользователя. Для будущей интеграции H23 сохранить проверку двух устройств и независимый повтор H24. Следующие сессии здесь не запускались. Не проверялись физический Telegram, PostgreSQL, настоящие провайдеры, пять новичков и дневной лимит. Публикации нет.
