# Проверка A2 · Mushroom 55e087a и опубликованное ядро ffd5d2f

Набор файлов в raw/reviewed.sha256 относительно Mushroom. AC1–7 из сохранённого ревью ядра. AC8–12 выполнены в отдельной копии A2, без .env, БД игроков и внешних платежей. Браузерные сценарии проверяют регрессии A1 и кошелька, без изменений UI. Кадры кошелька в raw/wallet. Перезапуск генерирует новую временную SQLite. Сборки предупреждают о размере некоторых чанков. История исправлений в problems.md. PostgreSQL и физические устройства не запускались.

В новой копии из корня Mushroom с теми же файлами для повтора этапа потребителя выполнить

```bash
for stage in check builds focused unit restart browser; do env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/home-field-h18-2/run.sh "$stage" || exit 1; done
```

- AC1 PASS · Точные цели, отклонение подмены ID в плане и наборе, отсутствие записи портрета для рамки, успешное применение портрета с зеркалом. После CHANGES скрыт весь ошибочный набор и шансы, отказ roll/burn сохранён для override и имитации БД (problems.md). core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC2 PASS · Default последним, профиль до и после совпадает. Preview, неизвестная рамка, выключенный каталог и пустой игрок отклонены. core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC3 PASS · Версия предложения на момент транзакции, обновлённый ответ при расхождении, проверка цены и валюты. Подставленные поля проигнорированы. core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC4 PASS · Нулевая цена до получения не даёт права. Выдача отдельно, смена цены, повтор, возврат к default, режим только для владельцев. core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC5 PASS · Недостаток, некорректная квитанция, отказ выдачи и выбора, потеря ответа после фиксации, сверка, повтор и конфликт ключа. core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC6 PASS · Параллельные обращения через очередь тестового адаптера, два игрока, один дебет, один выбор. Чужая и неактивная запись не дают права. Баланс забега и портрет сохранены. core/raw/focused.log, vendor/backpack-game-core/tests/window-frames.test.js, verdict-core.json
- AC7 PASS · Публичный импорт modules/assets. npm test 539/539, без пропусков. npm pack --dry-run включает JS и d.ts, 343 файла. git diff --check и SHA-256 8 файлов. Независимое заключение отдельно в verdict-core.json. core/raw/test.log, core/raw/pack.log, core/raw/reviewed-core.sha256, verdict-core.json
- AC8 PASS · Опубликованный core и 8 файлов совпадают. 10 исходных доказательств целы. game:core:check прошёл. raw/core-check.log, core/raw/reviewed-core.sha256, core/raw/proof-core.sha256, verify.sh
- AC9 PASS · GET с сессией не меняет профиль, кошелёк и выбор. Нет доступа анонимно, при отключении или откате. C применяется, A/B только preview. Покупки запрещены. Поля клиента проигнорированы, портрет применяется отдельно. tests/game/window-frames.test.js, raw/focused.log, app/server/create-app.js
- AC10 PASS · Только тестовый каталог. Обновлённое предложение при отсутствии и смене версии, ключ, повтор и конфликт, два входа, бесплатная выдача и смена цены. На файловой SQLite после таймаута и нового процесса один дебет −6, один экземпляр, остаток 10. tests/game/window-frames.test.js, raw/focused.log, restart.mjs, raw/start.log, raw/resume.log
- AC11 PASS · Параллельные HTTP запросы с одинаковым и разными ключами, два игрока, выбор единственный. Нехватка, триггеры отказа INSERT/UPDATE, общая блокировка кошелька. На диске строки активного забега и героев не меняются. app/server/services/window-frame-service.js, tests/game/window-frames.test.js, raw/focused.log, raw/start.log, raw/resume.log
- AC12 PASS · 682/682 game:test, обе сборки, 16/16 профильных E2E без повторов, 35 пар кошелька с пустым brokenImages и без overflowX. git diff --check. Независимое заключение в verdict.json. raw/unit.log, raw/ordinary.log, raw/pilot.log, raw/browser.log, raw/wallet/390-en-wallet.json, raw/wallet/1440-ru-wallet.json
