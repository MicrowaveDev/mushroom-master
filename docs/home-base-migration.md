# Лесная опушка · сохранения v2

Карта v2 открывается только в пилоте. Участок начинается в точке (608, 400), шаг по обеим осям равен 144. Нумерация с нуля. Клетки в столбцах 6–11 доступны в рядах 0–1 и 3–9. Ряды 7–9 занимают всю ширину. Ряд 2 оставлен для выхода к воротам. Дом занимает 2×2, дверь находится на 72 единицы ниже середины основания. Нельзя занять ни одну из двух клеток непосредственно перед дверью.

## Что увидит игрок с сохранением v1

При чтении сервер проверяет прежние границы 4×2 и место, которое занимал дом 3×2. Ко всем номерам столбцов прибавляется 6. Ряд, порядок предметов, владение, ревизия и признак знакомства сохраняются. Например, дом (1, 0), фонарь (0, 1) и купленная в симуляторе скамья (0, 0) переходят в (7, 0), (6, 1) и (6, 0). Для скамьи по-прежнему нужно подтверждение владения от тестового магазина.

GET и bootstrap оставляют старую строку в базе. При первом подтверждённом изменении сервер в одной транзакции сохраняет исходные поля `revision`, `introduced` и исходный текст `placements_json` в nullable-колонке `v1_backup_json`, записывает карту v2 и увеличивает ревизию. Новые участки сразу получают v2 и пустую резервную колонку. Старая вкладка с PUT версии 1 получает 400, её нужно обновить. Повтор с устаревшей ревизией получает 409. Нечитаемая запись, неизвестная версия или отсутствие подтверждения владения исключают участок из bootstrap. GET и попытка записать поверх такого сохранения возвращают 409. Арена остаётся доступной.

## Откат пилота

Отключить `HOME_BASE_PILOT` и перезапустить локальный сервер. Bootstrap больше не содержит участка, GET и PUT отвечают 403. Повторное включение флага возвращает последнюю подтверждённую ревизию. Команды SQL для этого не нужны.

## Проверка старой сборки на локальной SQLite

Если нужен запуск кода v1 после сохранения в v2, остановить сервер и работать на отдельной копии тестовой базы. Сначала сохранить полную копию v2. В каталоге с базой открыть `sqlite3 -bail glade.sqlite`. Для файла резервной копии выбрать **новое имя**. Оба блока ниже используют `before-v1.sqlite`. Закрыть все вкладки, чтобы старый черновик не сохранился после возврата ревизии.

```sql
.backup before-v1.sqlite
BEGIN IMMEDIATE;
UPDATE player_home_state
SET map_version = 1,
    revision = json_extract(v1_backup_json, '$.revision'),
    introduced = json_extract(v1_backup_json, '$.introduced'),
    placements_json = json_extract(v1_backup_json, '$.placements_json')
WHERE map_version = 2 AND v1_backup_json IS NOT NULL;
SELECT changes() AS downgraded;
COMMIT;
```

Записать число `downgraded` и проверить старую сборку на этой копии. Участки, созданные сразу на v2, остаются в базе, но скрыты для v1. Не редактировать расстановки во время проверки старого кода. Остановить старую сборку и снова открыть `sqlite3 -bail glade.sqlite` из того же каталога. Следующий блок возвращает только участки без изменений с момента отката.

```sql
ATTACH DATABASE 'before-v1.sqlite' AS saved;
BEGIN IMMEDIATE;
UPDATE main.player_home_state AS current
SET map_version = 2, revision = old.revision,
    introduced = old.introduced, placements_json = old.placements_json
FROM saved.player_home_state AS old
WHERE current.player_id = old.player_id AND old.map_version = 2
  AND current.map_version = 1 AND current.v1_backup_json = old.v1_backup_json
  AND current.revision = json_extract(old.v1_backup_json, '$.revision')
  AND current.introduced = json_extract(old.v1_backup_json, '$.introduced')
  AND current.placements_json = json_extract(old.v1_backup_json, '$.placements_json');
SELECT changes() AS restored;
COMMIT;
DETACH DATABASE saved;
```

Сверить `restored` с `downgraded`. При расхождении сохранить обе копии и сверить изменённые строки по `player_id` до следующего запуска. Эти команды рассчитаны на SQLite с JSON и UPDATE FROM. PostgreSQL в этой проверке не участвовал.

## Автоматические проверки

Из корня проекта запустить `node --test tests/game/home-base.test.js tests/game/home-base-api.test.js`. Сценарий миграции начинает с прежней схемы SQLite, проверяет 87 вариантов расстановки v1, ошибку в транзакции, повтор записи и отключение пилота. Для запуска только миграции без HTTP использовать `node --test --test-name-pattern='reopen a v1' tests/game/home-base-api.test.js`.
