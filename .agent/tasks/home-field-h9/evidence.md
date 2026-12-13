# H9 · #11 · f1938d6a74b44d445dced0fa7ee8b663165c4841

Core 4a70f67a475f1eee8da4525d51739ad76a488493. Файлы после изменений перечислены в raw/reviewed.sha256. Команды из Mushroom в отдельной копии по handoff.md. Для каждого кадра в raw рядом лежит JSON. Открывать JSON перед PNG.

## AC1 · PASS

Без флагов closed-pilot, dev с field=1, обычная сборка и Classic, forceFallback, unsupported и disabled. Без шапки и canvas во время подготовки.

raw/modes.log · raw/pilot/

- `bash .agent/tasks/home-field-h9/check.sh build`

## AC2 · PASS

H1 расположение и H3a поверхности. RU и EN на 375×667, 390×844, 1440×900 без прокрутки. Проверены центры кнопок и цены. Подтверждение штрафа отдельно.

raw/before/ · raw/pilot/ · raw/modes.log · raw/workshop/penalty.png

- `bash .agent/tasks/home-field-h9/check.sh before`
- `bash .agent/tasks/home-field-h9/check.sh build`
- `bash .agent/tasks/home-field-h9/check.sh workshop`

## AC3 · PASS

Tab, Escape, возврат фокуса, reduced motion, четыре размера с отступами. Пять одинаковых предметов, переход к последнему и обратно, авторазмещение по ID. У предложений до и после раскрытия проверены доступные имена с бонусами и вместимостью.

raw/workshop.log · raw/workshop/focus.png · raw/workshop/storage-end.png · raw/workshop/insets-375.png

- `bash .agent/tasks/home-field-h9/check.sh workshop`

## AC4 · PASS

Обе последовательности invalid → valid → rotated с reload. Ошибка над сеткой, цена при перетаскивании. Обрыв refresh не списывает монеты, повтор списывает одну.

raw/workshop.log · raw/classic.log · raw/workshop/touch-invalid.png · raw/workshop/pointer-valid.png · raw/workshop/mask.png

- `bash .agent/tasks/home-field-h9/check.sh workshop`
- `bash .agent/tasks/home-field-h9/check.sh classic`

## AC5 · PASS

Покупка и размещение в обучении по экземпляру, пропуск, слияние между раундами.

raw/workshop/tutorial.png · raw/workshop/fusion-pending.png · raw/workshop/fusion.png · raw/workshop.log · raw/classic.log

- `bash .agent/tasks/home-field-h9/check.sh workshop`
- `bash .agent/tasks/home-field-h9/check.sh classic`

## AC6 · PASS

Повтор H7 из мастерской. Выбор сохранён, запросов мутации нет, сворачивание, Back, retry, у недоступного ингредиента нет стрелки.

raw/book.log · raw/book/375-missing.png · raw/book/390-ru-prep.png · raw/book/1440-en-article.png

- `bash .agent/tasks/home-field-h9/check.sh book`
- `bash .agent/tasks/home-field-h9/check.sh workshop`

## AC7 · PASS

Вызов с двумя сессиями, reload и готовность соперника, продолжение, отказ и подтверждение выхода.

raw/workshop/challenge.png · raw/workshop.log · raw/browser.log · raw/classic.log · raw/navigation/ · raw/windows/

- `bash .agent/tasks/home-field-h9/check.sh workshop`
- `bash .agent/tasks/home-field-h9/check.sh browser`
- `bash .agent/tasks/home-field-h9/check.sh classic`

## AC8 · PASS

Публичные компоненты и слоты без изменения ядра. 675 тестов, две сборки, 7 + 5 + 25 + 39 браузерных сценариев. Независимое решение отдельно в verdict.json.

raw/unit.log · raw/build.log · raw/pilot.log · raw/checks.log

- `bash .agent/tasks/home-field-h9/check.sh unit`
- `bash .agent/tasks/home-field-h9/check.sh build`
- `bash .agent/tasks/home-field-h9/check.sh workshop`
- `bash .agent/tasks/home-field-h9/check.sh book`
- `bash .agent/tasks/home-field-h9/check.sh browser`
- `bash .agent/tasks/home-field-h9/check.sh classic`

В одном промежуточном прогоне 4-T не получил предмет персонажа после обновления. Полный повтор прошёл без правок генерации. Для вызова ожидаем подключение SSE. Vite предупреждает о размере чанков и смешанном импорте ArtifactGridBoard. Физический Telegram вне проверки. После исправления доступного имени по первому ревью повторены workshop, book, unit и build. Classic и browser выполнены до локальных исправлений подсказки и доступного имени в мастерской. Промежуточные попытки в raw/iterations исключены.
