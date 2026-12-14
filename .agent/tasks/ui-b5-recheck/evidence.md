# B5 · R1 и R2 на 274f060 / ffd5d2f

[Галерея](raw/gallery.html) · [Сводка](raw/summary.json) · [Воспроизведение](handoff.md) · [Независимое решение](verdict.json)

537 пар PNG/JSON, из них 350 на закрытой сборке. Before и after — разные забеги одной версии. Команды запускать в чистой копии по handoff. Для всех скриншотов есть одноимённый JSON.

## AC1 · PASS

Четыре solo в двух локалях от поляны до возврата домой на закрытой сборке без query. В after после итогов сразу открыта запись. В before дополнительно сверены итоги после обновления.

[raw/summary.json](raw/summary.json) · [raw/before/ru-01-home-390-100.png](raw/before/ru-01-home-390-100.png) · [raw/after/ru-04-entry-390-100.png](raw/after/ru-04-entry-390-100.png) · [raw/after/en-09-fight-1440-125.png](raw/after/en-09-fight-1440-125.png) · [raw/after/en-12-recap-1440-125.png](raw/after/en-12-recap-1440-125.png) · [raw/after/ru-13-replay-390-100.png](raw/after/ru-13-replay-390-100.png) · [raw/after/en-14-return-390-100.png](raw/after/en-14-return-390-100.png)

    bash .agent/tasks/ui-b5-recheck/run.sh before
    bash .agent/tasks/ui-b5-recheck/run.sh after

## AC2 · PASS

R1. После двойного ввода один POST, успешный ответ 200 потерян после записи, клиент сам выполнил GET /api/bootstrap. Один переход без перезагрузки и 409. ID, пять предложений и одно использование лимита совпали. При повторном входе с новым ключом восстановлен шаг размещения и экземпляр иглы. Отдельные RU/EN E2E lost, offline и rejected покрывают также сбой чтения и отказ до записи.

[raw/after.log](raw/after.log) · [raw/after/ru-03-loading-390-100.png](raw/after/ru-03-loading-390-100.png) · [raw/after/en-04-entry-390-100.png](raw/after/en-04-entry-390-100.png) · [raw/after/ru-07-restored-390-100.png](raw/after/ru-07-restored-390-100.png) · [raw/after/ru-trace.json](raw/after/ru-trace.json) · [raw/after/en-trace.json](raw/after/en-trace.json) · [raw/browser.log](raw/browser.log)

    bash .agent/tasks/ui-b5-recheck/run.sh after
    bash .agent/tasks/ui-b5-recheck/run.sh browser
    python3 .agent/tasks/ui-b5-recheck/verify.py --sqlite

## AC3 · PASS

Две новые SQLite. 4 старта, 21 раунд и 21 запрос Ready. По одному сезонному результату и одному использованию лимита на профиль. Начислено 22 споры и 115 единиц мицелия. Транзакции и суммы совпали с правилами 9-A/B, итогами и кошельком после возврата и обновления поляны. Состояние после повтора и возврата неизменно. Размещение экземпляра проверено при первом Ready.

[raw/summary.json](raw/summary.json) · [raw/before/ru-trace.json](raw/before/ru-trace.json) · [raw/before/en-trace.json](raw/before/en-trace.json) · [raw/after/ru-trace.json](raw/after/ru-trace.json) · [raw/after/en-trace.json](raw/after/en-trace.json) · [raw/before/ru-12-refreshed-390-100.png](raw/before/ru-12-refreshed-390-100.png) · [raw/after/ru-14-return-390-100.png](raw/after/ru-14-return-390-100.png) · [verify.py](verify.py)

    bash .agent/tasks/ui-b5-recheck/run.sh before
    bash .agent/tasks/ui-b5-recheck/run.sh after
    python3 .agent/tasks/ui-b5-recheck/verify.py --sqlite

## AC4 · PASS

Все 87 строк последних боёв попарно совпали в порядке UI. Тексты live и replay сравнивались между собой. ID боя, число и индексы событий сверены с battle_events. В контрольных проходах по 13 строк, после потери ответа 17 RU и 44 EN.

[raw/summary.json](raw/summary.json) · [raw/after/ru-11-log-390-100.png](raw/after/ru-11-log-390-100.png) · [raw/after/ru-13-replay-390-100.png](raw/after/ru-13-replay-390-100.png) · [raw/after/en-trace.json](raw/after/en-trace.json) · [raw/before/en-trace.json](raw/before/en-trace.json)

    bash .agent/tasks/ui-b5-recheck/run.sh before
    bash .agent/tasks/ui-b5-recheck/run.sh after
    python3 .agent/tasks/ui-b5-recheck/verify.py --sqlite

## AC5 · PASS

R2. В живом ответе Ready герой найден по lastRound.mushroomId. До обновления видны Тхалла и рамка C, оба рисунка загружены с 200. Обновление в before сохранило иллюстрацию и суммы. 40 первых итогов в матрице RU/EN 348×620, 375×667, 390×844, 1280×900, 1440×900 при 100/125%. В обеих сериях замерены границы рисунка и попадание в центр ссылки. Проверены утроенная подсказка, изменение размера, прокрутка, touch, Enter, Space, Escape, фокус авторазмещения и паузы, пустой журнал, Telegram Back, insets и reduced motion. Ограничения на малой высоте перечислены в handoff.

[raw/gallery.html](raw/gallery.html) · [raw/after/ru-12-recap-348-125.png](raw/after/ru-12-recap-348-125.png) · [raw/after/en-12-recap-1440-125.png](raw/after/en-12-recap-1440-125.png) · [raw/before/ru-12-refreshed-390-100.png](raw/before/ru-12-refreshed-390-100.png) · [raw/after/en-05-long-375-125.png](raw/after/en-05-long-375-125.png) · [raw/after/ru-02-empty-390-100.png](raw/after/ru-02-empty-390-100.png) · [raw/after/ru-09-fight-1280-125.png](raw/after/ru-09-fight-1280-125.png) · [raw/after/en-trace.json](raw/after/en-trace.json)

    bash .agent/tasks/ui-b5-recheck/run.sh before
    bash .agent/tasks/ui-b5-recheck/run.sh after
    python3 .agent/tasks/ui-b5-recheck/verify.py --sqlite

## AC6 · PASS

Обычная сборка и closed-pilot прошли. Предупреждение Vite о размере чанка. Classic, forceFallback, unsupported и disabled в RU/EN 8/8. Модульные 699/699. Зарегистрированные E2E арены, журнала, наград, восстановления старта, обучения 31/31 без повторных попыток. Challenge исключены. Единственный маршрут с query в этих файлах относится к исключённому challenge.

[raw/ordinary.log](raw/ordinary.log) · [raw/pilot.log](raw/pilot.log) · [raw/classic.log](raw/classic.log) · [raw/unit.log](raw/unit.log) · [raw/browser.log](raw/browser.log) · [raw/bundles.sha256](raw/bundles.sha256) · [local.cjs](local.cjs)

    bash .agent/tasks/ui-b5-recheck/run.sh builds
    bash .agent/tasks/ui-b5-recheck/run.sh classic
    bash .agent/tasks/ui-b5-recheck/run.sh unit
    bash .agent/tasks/ui-b5-recheck/run.sh browser

## AC7 · PASS

Изменён только собственный каталог. Манифест от корня включает стенд, доказательства, исходники и тесты. Вердикт рецензента создаётся после фиксации манифеста.

[handoff.md](handoff.md) · [raw/reviewed.sha256](raw/reviewed.sha256) · [verify.py](verify.py)

    python3 .agent/tasks/ui-b5-recheck/verify.py --sqlite
    git status --short --untracked-files=all
    shasum -a 256 -c .agent/tasks/ui-b5-recheck/raw/reviewed.sha256

## Ограничения

Синтетические профили, локальная тестовая витрина с предметами за монеты забега. В четырёх проходах выпало поражение, положительного бонуса завершения не было. Победа не заявлена как живая проверка этого прогона. Telegram, увеличение и ввод эмулированы в Chromium. Полный H24, физические устройства, реальные операции и параллельный старт с нескольких устройств вне проверки. Остаточные замечания C6/R1 по короткому экрану остаются у H23.
