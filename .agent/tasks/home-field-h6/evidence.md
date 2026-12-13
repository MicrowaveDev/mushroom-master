# H6 · #11 · локальные проверки

База 9f0ef3006addddd4d1b20b148752faff44af4854, core d226439. Проверенные изменения указаны в raw/reviewed.sha256. Повторять команды в чистой APFS-копии по handoff.md. Для before взять исходную базу. Для остальных проверок взять проверенные файлы. У PNG есть одноимённый JSON. Сводка владельца после исправления P2 (см. problems.md).

## AC1 · PASS

Проверены исторические Git-версии G7 и H1–H5, включая H3-icons и H3a. До правок снято 12 кадров.

[raw/input.log](raw/input.log) [raw/history.log](raw/history.log) [raw/proof.log](raw/proof.log) [raw/before/development-375-settings.png](raw/before/development-375-settings.png) [raw/before/development-1440-friends.png](raw/before/development-1440-friends.png)

- `bash .agent/tasks/home-field-h6/check.sh before`
- `python3 .agent/tasks/home-field-h6/proof.py`

## AC2 · PASS

Код и добавление друга через форму, имя, вкладки, своя позиция и рейтинг 1000.

[raw/verified.log](raw/verified.log) [raw/frames/390-ru-friends.png](raw/frames/390-ru-friends.png) [raw/frames/1440-en-rank.png](raw/frames/1440-en-rank.png)

- `bash .agent/tasks/home-field-h6/check.sh community`

## AC3 · PASS

Отправитель видит ожидание без действий получателя. Отказ проверен сервером и перезагрузкой. Во время игры повторный вызов отключён. Лента с наградами и забегом. Отдельно проверены посторонний игрок и истечение срока. Подсказка о выборе Кирта заменяет недоступное продолжение.

[raw/verified.log](raw/verified.log) [raw/unit.log](raw/unit.log) [raw/frames/375-sent.png](raw/frames/375-sent.png) [raw/frames/390-ru-declined.png](raw/frames/390-ru-declined.png) [raw/frames/1440-ru-feed.png](raw/frames/1440-ru-feed.png) [raw/frames/375-active.png](raw/frames/375-active.png) [raw/frames/390-ru-other.png](raw/frames/390-ru-other.png)

- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh unit`

## AC4 · PASS

Принятие создаёт один совместный забег, открывает подготовку без canvas. SSE отражает готовность и отмену готовности соперника. Отправитель получает обновление по опросу и продолжает тот же забег. Забег другого бойца и выбранная Тхалла не меняются при открытии обеих вкладок.

[raw/verified.log](raw/verified.log) [raw/classic.log](raw/classic.log) [raw/frames/390-ru-incoming.png](raw/frames/390-ru-incoming.png) [raw/frames/1440-en-incoming.png](raw/frames/1440-en-incoming.png) [raw/frames/1440-en-other.png](raw/frames/1440-en-other.png)

- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh classic`

## AC5 · PASS

Сбой записи, повтор и проверка bootstrap. После reload EN, меньше движения, обучение, 2x и локальная позиция кнопок. Длинная подпись переносится.

[raw/verified.log](raw/verified.log) [raw/stress.log](raw/stress.log) [raw/stress/long-labels.png](raw/stress/long-labels.png) [raw/frames/375-ru-settings.png](raw/frames/375-ru-settings.png) [raw/frames/1440-en-settings.png](raw/frames/1440-en-settings.png)

- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh stress`

## AC6 · PASS

Задержка, обрыв, повтор GET, пустые списки, три пути Back, возврат фокуса, один диалог, пауза, поворот, клавиатурный цикл, прокрутка 21 строки.

[raw/verified.log](raw/verified.log) [raw/stress.log](raw/stress.log) [raw/browser.log](raw/browser.log) [raw/frames/390-retry.png](raw/frames/390-retry.png) [raw/stress/ranking-bottom.png](raw/stress/ranking-bottom.png) [raw/pilot/closed-pilot-390-notifications.png](raw/pilot/closed-pilot-390-notifications.png)

- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh stress`
- `bash .agent/tasks/home-field-h6/check.sh browser`

## AC7 · PASS

Визуальная проверка отдельно от действий. Тёмное лесное стекло, рисованные символы, контрастные подписи и фокус. В 52 кадрах проверены края, попадание в центр, размеры, пересечения и переполнение. JSON проверены до просмотра PNG.

[raw/proof.log](raw/proof.log) [raw/verified.log](raw/verified.log) [raw/frames/375-ru-friends.png](raw/frames/375-ru-friends.png) [raw/frames/390-en-settings.png](raw/frames/390-en-settings.png) [raw/frames/1280-en-rank.png](raw/frames/1280-en-rank.png) [raw/frames/1440-ru-friends.png](raw/frames/1440-ru-friends.png) [raw/pilot/closed-pilot-1440-settings.png](raw/pilot/closed-pilot-1440-settings.png)

- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh build`

## AC8 · PASS

Ядро 529, Mushroom 675, браузер H6 6, поле 46, Classic 22. Два билда, реальный пилот без параметров, dev и обычный режим, откат, неподдерживаемый герой и прямые маршруты. Стандартный шаблон *.spec.js регистрирует тест автоматически.

[raw/core.log](raw/core.log) [raw/unit.log](raw/unit.log) [raw/build.log](raw/build.log) [raw/pilot.log](raw/pilot.log) [raw/modes.log](raw/modes.log) [raw/browser.log](raw/browser.log) [raw/classic.log](raw/classic.log) [raw/verified.log](raw/verified.log) [raw/stress.log](raw/stress.log) [raw/pilot/closed-pilot-390-friends.png](raw/pilot/closed-pilot-390-friends.png)

- `bash .agent/tasks/home-field-h6/check.sh unit`
- `bash .agent/tasks/home-field-h6/check.sh build`
- `bash .agent/tasks/home-field-h6/check.sh browser`
- `bash .agent/tasks/home-field-h6/check.sh classic`
- `bash .agent/tasks/home-field-h6/check.sh community`
- `bash .agent/tasks/home-field-h6/check.sh stress`
- `cd vendor/backpack-game-core && npm test`

