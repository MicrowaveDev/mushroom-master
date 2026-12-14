# B5 · CHANGES · f77a32e / ffd5d2f

[Галерея](raw/gallery.html) · [Сводка](raw/summary.json) · [Дефекты](problems.md) · [Команды воспроизведения](handoff.md)

657 PNG/JSON, из них 472 кадра стенда и 185 зарегистрированных E2E. Каждый PNG имеет одноимённый JSON. Before и after — разные забеги одной сборки. Скрипты запускаются в чистом окружении по handoff.

## AC1 · PASS

Шесть завершённых solo на трёх новых БД. Из поляны через мастерскую и бой к итогам, повтору и домой. Direct открывает повтор сразу. В основной матрице между итогами и повтором проверено обновление страницы.

[raw/summary.json](raw/summary.json) · [raw/direct/ru-12-recap-390-100.png](raw/direct/ru-12-recap-390-100.png) · [raw/direct/en-13-replay-390-100.png](raw/direct/en-13-replay-390-100.png) · [raw/after/ru-14-return-390-100.png](raw/after/ru-14-return-390-100.png)

    bash .agent/tasks/ui-b5/run.sh before
    bash .agent/tasks/ui-b5/run.sh after
    node .agent/tasks/ui-b5/direct.mjs after .agent/tasks/ui-b5/raw/direct

## AC2 · FAIL

Повтор после потери 200 попадает в 409 и оставляет кнопку повтора. После входа тот же забег. Новый ключ сессии того же игрока восстанавливает шаг размещения и точный экземпляр предмета. На поляне с Continue осталась подсказка о выборе героя.

[problems.md](problems.md) · [raw/after.log](raw/after.log) · [raw/after/ru-04-retry-390-100.png](raw/after/ru-04-retry-390-100.png) · [raw/after/en-04-continue-390-100.png](raw/after/en-04-continue-390-100.png) · [raw/after/ru-07-restored-390-100.png](raw/after/ru-07-restored-390-100.png) · [raw/after/ru-trace.json](raw/after/ru-trace.json) · [raw/after/en-trace.json](raw/after/en-trace.json)

    bash .agent/tasks/ui-b5/run.sh after
    node .agent/tasks/ui-b5/direct.mjs after .agent/tasks/ui-b5/raw/direct

## AC3 · PASS

33 раунда, 33 Ready, 6 созданных забегов. Отдельно 4 отклонённых старта после явного повторного нажатия. По одному начислению за раунд, один сезонный результат на забег. Мицелий и споры совпали с итогами и кошельком. Положительного бонуса завершения в этих боях не было. Размещение пишется к Ready, проверен ID после первого раунда.

[raw/summary.json](raw/summary.json) · [raw/after/ru-trace.json](raw/after/ru-trace.json) · [raw/before/en-trace.json](raw/before/en-trace.json) · [raw/direct/en-trace.json](raw/direct/en-trace.json) · [raw/after/ru-12-refreshed-390-100.png](raw/after/ru-12-refreshed-390-100.png) · [raw/after/ru-14-return-390-100.png](raw/after/ru-14-return-390-100.png) · [verify.py](verify.py)

    bash .agent/tasks/ui-b5/run.sh before
    bash .agent/tasks/ui-b5/run.sh after
    node .agent/tasks/ui-b5/direct.mjs after .agent/tasks/ui-b5/raw/direct

## AC4 · PASS

Все 169 строк последних боёв попарно совпали с UI повторов в порядке отображения. Число строк сверено с индексами battle_events для того же battle_id. В after 25 RU и 53 EN, before 20 и 32, direct 23 и 16.

[raw/after/ru-11-log-390-100.png](raw/after/ru-11-log-390-100.png) · [raw/after/ru-13-replay-390-100.png](raw/after/ru-13-replay-390-100.png) · [raw/after/ru-trace.json](raw/after/ru-trace.json) · [raw/after/en-trace.json](raw/after/en-trace.json) · [raw/summary.json](raw/summary.json)

    bash .agent/tasks/ui-b5/run.sh before
    bash .agent/tasks/ui-b5/run.sh after
    node .agent/tasks/ui-b5/direct.mjs after .agent/tasks/ui-b5/raw/direct

## AC5 · FAIL

Тхалла отсутствует при первом открытии итогов поражения, появляется после обновления. Проверены 5 размеров в обеих локалях, 100/125%, утроенный текст подсказки, смена размера, касание, фокус авторазмещения и паузы, Enter, Escape, Space, Back Telegram, пустой журнал, загрузка, ошибка и возврат. Цели после прокрутки проверены по центру. На малой высоте часть содержимого требует прокрутки.

[problems.md](problems.md) · [raw/gallery.html](raw/gallery.html) · [raw/after/en-12-recap-390-100.png](raw/after/en-12-recap-390-100.png) · [raw/after/en-12-refreshed-390-100.png](raw/after/en-12-refreshed-390-100.png) · [raw/before/ru-05-long-348-125.png](raw/before/ru-05-long-348-125.png) · [raw/after/en-09-fight-1440-125.png](raw/after/en-09-fight-1440-125.png) · [raw/wait-after.log](raw/wait-after.log)

    bash .agent/tasks/ui-b5/run.sh before
    bash .agent/tasks/ui-b5/run.sh after

## AC6 · PASS

685/685 game:test, обе сборки, 8/8 Classic включая forceFallback, unsupported и disabled, 23/23 E2E арены, истории, итогов и обучения, без повторных попыток, исключены challenge. Бандлер предупреждает о размере чанка.

[raw/unit.log](raw/unit.log) · [raw/browser.log](raw/browser.log) · [raw/ordinary.log](raw/ordinary.log) · [raw/pilot.log](raw/pilot.log) · [raw/classic.log](raw/classic.log) · [raw/bundles.sha256](raw/bundles.sha256)

    bash .agent/tasks/ui-b5/run.sh builds
    bash .agent/tasks/ui-b5/run.sh unit
    bash .agent/tasks/ui-b5/run.sh browser
    bash .agent/tasks/ui-b5/run.sh classic

## AC7 · PASS

Стенд и отчёты ограничены ui-b5. Манифест от корня включает исходники, сценарии и доказательства. Вердикт рецензента создаётся после фиксации манифеста.

[handoff.md](handoff.md) · [raw/reviewed.sha256](raw/reviewed.sha256) · [verify.py](verify.py)

    python3 .agent/tasks/ui-b5/verify.py --sqlite

## Границы

Подготовить direct.mjs через patch по handoff. Во всех сценариях стенда локальный closed-pilot без query. Dev-сессии, заданный ассортимент и искусственная потеря ответа. Только игровая игла за монеты синтетического забега. Встроенные E2E работают в тестовой конфигурации. Физический Telegram, полный H24, приглашения, платежи, выдачи A/B, победа в забеге, дневной лимит и исследование с новичками не проверялись. Размеры текста и insets эмулированы в Chromium. Кадры отражают отдельные состояния, не покрывают каждый момент анимации.
