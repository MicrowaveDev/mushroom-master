# #11 · B4 · передача координатору

Копия /tmp/mb-ui.rLPkL802/B4, main 4c8d08d7eab33dc265a9a6c45a969a63a1bb0084, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. B1, B3 и C5 уже на базе. [Проверки](evidence.md), [галерея](raw/gallery.html), [диагностика](problems.md), [вердикт](verdict.json).

Перенести только следующие файлы из корня игры.

- web/src/components/prep/WorkshopTutorial.js
- web/src/components/prep/WorkshopMenu.js
- web/src/pages/PrepScreen.js
- web/src/home-field/workshop.css
- web/src/main.js (только передача текущего шага и двух событий, исключение второго popup)
- tests/game/home-field-tutorial-pilot.spec.js
- .agent/tasks/ui-b4/{spec.md,problems.md,handoff.md,evidence.md,evidence.json,verdict.json,review-1.json,run.sh,read.mjs,classic.mjs,verify.py,raw/.gitignore,raw/reviewed.sha256}

Тяжёлые raw, dist, БД и tmp оставить локально. Перенос, повтор стыков при расхождении, коммит и push выполняет координатор. Для B5 проверить продолжение забега с открытым обучением. В обновлении Flow B на H23 отметить подсказку над действиями размещения, восстановление после Escape, команду «Переместить» после перезагрузки и паузу в строке боя. Следующие этапы не запускались.

Проверка из корня текущей копии

```sh
f=.agent/tasks/ui-b4
python3 "$f/verify.py"
shasum -a 256 -c "$f/raw/reviewed.sha256"
git diff --check
```

Воспроизведение в отдельной копии на той же базе с зависимостями, без .env и прежних raw. Сначала взять только скрипты B4, затем добавить продукт и тест перед builds. Порты 4634, 4734 и 4834. Не перезаписывать текущие доказательства.

```sh
f=.agent/tasks/ui-b4
mkdir -p tmp "$f/raw"
for step in baseline before; do env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" "$step" || exit; done
# Теперь добавить изменения B4
for step in builds browser after unit; do env -i PATH="$PATH" HOME="$HOME" bash "$f/run.sh" "$step" || exit; done
python3 "$f/verify.py" --gallery
```

Ограничения описаны в evidence.md. Тесты локальные, без приглашений и оплаты. На коротком экране доступна прокрутка к верхним клеткам. Цель и кнопки размещения имеют приоритет при выборе. Обучение использует прежнее сохранение настроек и не меняет правила игры.

Первое независимое ревью вернуло CHANGES для AC4. Проверка длинной строки повторена после стабилизации шрифта, с клавиатуры и с проверкой границ до и после PNG. См. [первое решение](review-1.json).
