# H2 · #11 · 9978a10eba6edaef7e811fdc1b173282fdff1fe0

Запрос координатора — только этап H2 из docs/immersive-game-sessions.md с общими критериями, wood из H1, реальное меню и профиль, единый допуск для H3–H12, сохранение контекста и пауза Phaser. Явный opt-in dev. Описать запуск и расширение. Один автор, независимый review по docs/home-field-sessions.md.

> Demonstrate a real menu and profile journey. One accessible Vue surface, small desktop panel or mobile sheet, large content mode, detail stack inside. Preserve origin, selected tab, scroll, field position and focus. Stop field input, pending walk, portal activation and animation while covered. Close once via Back/Escape, handle refresh and cold links without assuming a live field. Check ten open/close cycles, no scene duplication, focus escape or stuck pause.

Ограничения — сохранить старые доказательства, APFS и временный SQLite, не использовать 4395/3395. Без коммитов, публикации, production, изменений журнала, арта, B3/#12, правил игры, авторизации, платежей и последующих этапов. Физический Telegram вне локальной приёмки.
Допущение — окно временное. Обновление возвращает к маршруту источника, прямой /profile остаётся самостоятельным. Решение — общий native dialog в core, локальная композиция и политика.

- AC1 Вход H1 PASS, база, изоляция и свежие кадры до изменений.
- AC2 Общая политика до и после bootstrap, ordinary, dev opt-in, closed без флага, disabled, forced, Classic, unsupported, empty, eligible.
- AC3 Wood, одно доступное окно, compact/large, рабочие меню и ProfileScreen с данными игрока и пустым прогрессом.
- AC4 Детали внутри окна, выбор вкладки, прокрутка, фокус и позиция сохраняются при возврате.
- AC5 Escape, Telegram и browser Back по одному уровню, фокус внутри, возврат к источнику, refresh и cold link.
- AC6 Пауза, отмена пути, запрет ввода и порталов, видимость, загрузка и выход без зависания, десять циклов и одна сцена.
- AC7 Кадры и геометрия RU/EN 390×844 touch и 1440×900, 375×667, 1280×800, insets, resize, reduced motion, доступность действий.
- AC8 Core first, публичные API, core test и pack, game:test, обе сборки, game:test:e2e, регистрация, flows и инструкция для H3–H12.

Проверка — изолированные npm gates и браузер с JSON/PNG, хеширование и независимое ревью по каждому AC.
