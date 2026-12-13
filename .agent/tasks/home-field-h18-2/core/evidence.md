# A2 · Только core 7b83209 + raw/reviewed-core.sha256

SHA-256 списка 14404759696732067c89349bc26f73cb4c92cd4b751f11c5b3b445cb60691848

Исходно node --test tests/profile-asset-state.test.js, 8/8 (raw/before.log). Повтор из корня A2 в отдельной копии с теми же изменениями (обновляет локальные логи и список) — `env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/home-field-h18-2/check-core.sh`. Логи raw остаются локально. Проверки автора, без компилятора TypeScript, БД, портов, HTTP и UI.

- AC1 PASS · Точные цели, отклонение подмены ID в плане и наборе, отсутствие записи портрета для рамки, успешное применение портрета с зеркалом. После CHANGES скрыт весь ошибочный набор и шансы, отказ roll/burn сохранён для override и имитации БД (problems.md). raw/focused.log, tests/window-frames.test.js
- AC2 PASS · Default последним, профиль до и после совпадает. Preview, неизвестная рамка, выключенный каталог и пустой игрок отклонены. raw/focused.log, tests/window-frames.test.js
- AC3 PASS · Версия предложения на момент транзакции, обновлённый ответ при расхождении, проверка цены и валюты. Подставленные поля проигнорированы. raw/focused.log, tests/window-frames.test.js
- AC4 PASS · Нулевая цена до получения не даёт права. Выдача отдельно, смена цены, повтор, возврат к default, режим только для владельцев. raw/focused.log, tests/window-frames.test.js
- AC5 PASS · Недостаток, некорректная квитанция, отказ выдачи и выбора, потеря ответа после фиксации, сверка, повтор и конфликт ключа. raw/focused.log, tests/window-frames.test.js
- AC6 PASS · Параллельные обращения через очередь тестового адаптера, два игрока, один дебет, один выбор. Чужая и неактивная запись не дают права. Баланс забега и портрет сохранены. raw/focused.log, tests/window-frames.test.js
- AC7 PASS · Публичный импорт modules/assets. npm test 539/539, без пропусков. npm pack --dry-run включает JS и d.ts, 343 файла. git diff --check и SHA-256 8 файлов. Независимое заключение отдельно в verdict-core.json. raw/test.log, raw/pack.log, raw/reviewed-core.sha256
