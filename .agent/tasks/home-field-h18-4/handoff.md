# #11 · H18.4 · A4 + C4

Копия /tmp/mb-ui.rLPkL802/A4 на main 6196c09a754ee19f91bd7a48e80b572956bfb12b, core ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2. Предыдущие передачи A2, A3, C3, H18.0 и field-catalog учтены. [Критерии](spec.md), [проверки](evidence.md), [диагностика](problems.md), [галерея](raw/gallery.html), [ревью](verdict.json).

## Перенос после сверки координатором

- web/src/home-field/FieldCatalog.js, FieldWallet.js, FieldWindow.js, FrameFitting.js, frame-copy.js, frame-fitting.css и frame-shop.js.
- tests/game/home-field-navigation.spec.js, tests/game/home-field-wallet.spec.js и tests/game/home-field-wallet.test.js.
- docs/game-requirements.md и docs/user-flows.md.
- Верхний уровень .agent/tasks/home-field-h18-4/ и только raw/.gitignore, raw/reviewed.sha256 из raw. Галерея, журналы, пары PNG/JSON, dist, tmp, SQLite, test-results остаются в копии.

Перед переносом из корня A4 выполнить python3 .agent/tasks/home-field-h18-4/verify.py и shasum -a 256 -c .agent/tasks/home-field-h18-4/raw/reviewed.sha256. Сверить общие файлы на новой базе и повторить затронутые сценарии. Не переносить изменения из временных файлов. Планы, ядро, арена, FieldCommunity и маршруты сервера не менялись. Коммит и публикация остаются координатору.

## Для A5

Входы Menu и Wallet ведут в одну витрину. Вкладка Frames → плитка → локальная примерка. Выбор хранится страницей preview. Подтверждение использует checkout, при нехватке заменяется кошельком с возвратом к preview. Владение и применение раздельны. Проекция HomeScreen при refreshWallet обновляет обёртку, поэтому frame-shop.js работает с общим вложенным объектом windowFrames. Нет коммерческих прав без серверного предложения. Никаких изменений цен и флагов.

A5 отдельно сверяет два устройства, длительное восстановление и итоговую сборку со смежными сессиями. Здесь Chromium, эмуляция Telegram, SQLite, тестовые аккаунты. Пополнение рамок имитируется зачислением тестовых спор в локальный кошелёк. Физический клиент, PostgreSQL, реальные провайдеры, приглашения, полный H24 и запуск следующих сессий вне объёма.
