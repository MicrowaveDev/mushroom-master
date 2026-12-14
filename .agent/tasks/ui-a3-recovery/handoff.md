# R2 · A3 → B5 · #11

Копия /tmp/mb-ui.rLPkL802/R2, main 37543ecb7908501373e2fdb1eefd4ca4a09b6847, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. [Галерея](raw/gallery.html), [результаты](evidence.md), [причина](problems.md), [ревью](verdict.json).

Перенести только следующие файлы и материалы через координатора.

- web/src/pages/RunCompleteScreen.js — runHero учитывает поле последнего раунда из ответа solo Ready при отсутствии ID в player.
- tests/game/run-recap-hero.test.js — новый тест двух форм данных и приоритета героя зрителя.
- tests/game/home-field-rewards.spec.js — добавлены RU/EN сценарии без перезагрузки. Сохранить прежнюю проверку с восстановлением повтора и изменения других владельцев при интеграции.
- .agent/tasks/ui-a3-recovery/ — верхний уровень, raw/.gitignore и raw/reviewed.sha256. Остальные raw, tmp, SQLite, dist и test-results оставить в копии.

До переноса выполнить python3 .agent/tasks/ui-a3-recovery/verify.py и shasum -a 256 -c .agent/tasks/ui-a3-recovery/raw/reviewed.sha256 из корня R2. После интеграции B5 повторить прямой маршрут и восстановление с общей версией R1. Сверить появление иллюстрации уже на первом открытии, запрос обеих PNG и неизменность итогов при возврате. В R2 нет изменений useGameRun.js, HomeScreen.js, правил, ядра, планов или старых задач. Публикация и коммиты у координатора. Полная B5, физический Telegram и H24 отдельно.
