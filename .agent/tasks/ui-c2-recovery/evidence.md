# C2 · восстановление после потери ответа

Проверена рабочая копия R1 поверх 37543ec, core ffd5d2f. Пути ниже относительно каталога задачи. Состав кандидата и данные зафиксированы в raw/reviewed.sha256 от корня проекта. Локальная галерея raw/gallery.html связывает изображения и JSON.

* AC1 PASS. На закрытой сборке /home без query удержали ответ после записи в собственной SQLite, проверили блокировку ввода и оборвали доставку. raw/before/{ru,en}-trace.json и кадры loading → lost → retry фиксируют 200, затем 409 и отсутствие перехода.
* AC2 PASS. raw/after/{ru,en}-trace.json показывает один POST старта, один переход к тому же ID, отсутствие reload, один расход и совпадение пяти предложений. Снимки SQLite pending и final идентичны. Обучение может писать настройки. Покупок нет.
* AC3 PASS. raw/targeted.log содержит 15 успешных тестов, включая недоступное чтение, пустой ответ, смену сессии, игрока и героя, другой режим и счётчик. raw/browser.log включает по три сценария в каждом языке с реальным локальным сервером и подменой транспорта, в том числе 409 до записи. Проверка повторного чтения исключает дублирование старта.
* AC4 PASS. raw/unit.log 697/697, raw/browser.log 37/37 по controls, playable, recovery, start-recovery. raw/ordinary.log и raw/pilot.log подтверждают сборки. raw/classic.log 8/8 по ordinary, forceFallback, unsupported и disabled. Полный E2E не запускался.

RU/EN, touch и Enter, эмуляция Telegram Back и отступов, reduced motion. Сценарий потери выполнялся при 390×844, состояния снимались с изменением размера до 348×620, 375×667, 390×844, 1280×900, 1440×900 при 100 и 125%. 44 пары до и 62 после. verify.py проверяет четыре трассы, все пары, ширину, изображения и попадание в цели от 44 px на поляне, при повторе и после прокрутки к предложению. Ограничения описаны в problems.md.

## Воспроизведение

Только в чистом отдельном клоне без .env, предыдущих tmp/r1-*, манифеста и старых кадров. С установленными зависимостями и скриптами задачи на базе, затем с применённым кандидатом в том же клоне. Команды от корня.

```sh
f=.agent/tasks/ui-c2-recovery
env -i HOME="$HOME" PATH="$PATH" npm run game:build -- --mode closed-pilot
env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" before
# Применить кандидат
for phase in builds after unit browser; do
  env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" "$phase" || exit 1
done
env -i HOME="$HOME" PATH="$PATH" node --test tests/web/field-start-recovery.test.js tests/web/use-game-run-api.test.js
python3 "$f/verify.py" --gallery
```

В R1 для проверки без записи выполнить python3 .agent/tasks/ui-c2-recovery/verify.py и shasum -a 256 -c для каждого манифеста. Старые галереи не перезаписывались, браузерный набор работал в tmp/r1-browser на портах 4651 и 4751, локальная проверка сборок на 4851.
