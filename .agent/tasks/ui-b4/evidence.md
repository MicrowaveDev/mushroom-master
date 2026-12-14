# B4 · проверка на 4c8d08d7eab33dc265a9a6c45a969a63a1bb0084 / ffd5d2f

Шаги запуска из [handoff](handoff.md). Пути от каталога задачи. Для каждого PNG рядом одноимённый JSON. Независимое решение отдельно в verdict.json.

## AC1 · PASS

После покупки видны выбранный экземпляр и предложение свободной клетки или авторазмещения. Для сумки указано место вне рюкзака. При ручном переносе после входа остаётся только цель. Проверены оба способа, исчезновение покупки из хранилища и следующий шаг.

[raw/after/ru-348-620-100-selected.png](raw/after/ru-348-620-100-selected.png) [raw/after/en-1440-900-125-selected.png](raw/after/en-1440-900-125-selected.png) [raw/browser/ru-auto-placed.png](raw/browser/ru-auto-placed.png) [raw/browser/en-manual-placed.png](raw/browser/en-manual-placed.png) [raw/browser/ru-bag-chosen.png](raw/browser/ru-bag-chosen.png) [raw/browser/en-bag-expanded.png](raw/browser/en-bag-expanded.png) [raw/browser.log](raw/browser.log)

## AC2 · PASS

Меню и друзья временно скрывают шаг. Проверены один диалог, Back браузера, Telegram Back, фокус, задержка, 503 и повтор чтения пустого списка. Escape закрывает меню предмета без записи о прохождении шага.

[raw/browser/ru-restore-loading.png](raw/browser/ru-restore-loading.png) [raw/browser/en-restore-error.png](raw/browser/en-restore-error.png) [raw/browser/ru-restore-friends.png](raw/browser/ru-restore-friends.png) [raw/browser/en-restore-item.png](raw/browser/en-restore-item.png) [raw/browser/ru-restore-escape.png](raw/browser/ru-restore-escape.png) [raw/browser.log](raw/browser.log)

## AC3 · PASS

Bootstrap задержан на повторном входе в /prep. При восстановлении без выбора подсказка называет команды меню. Пропуск сохраняется после перезагрузки в том же забеге. Из ручного размещения в бой без пропуска, Space останавливает показ, за 1000 мс индекс не меняется, касание продолжает показ.

[raw/browser/ru-restore-restored.png](raw/browser/ru-restore-restored.png) [raw/browser/en-restore-restored.png](raw/browser/en-restore-restored.png) [raw/browser/ru-manual-paused.png](raw/browser/ru-manual-paused.png) [raw/browser/en-manual-paused.png](raw/browser/en-manual-paused.png) [raw/browser.log](raw/browser.log)

## AC4 · PASS

Две локали, шесть размеров, 100 и 125%, отступы Telegram, три шага. В after.log для каждой цели записаны класс, x, y, ширина, высота, нижний край, попадание в центр и переполнение. После resize прокручиваем цель в видимую область. В browser кадры идут без принудительной прокрутки. Отдельная подстановка длинной строки в DOM проверяет перенос и доступ к пропуску через Tab. После CHANGES размеры при 20 px, попадание и границы над панелью проверяются до и после снимка в строках LONG файла after.log.

[raw/before/ru-348-620-125-selected.png](raw/before/ru-348-620-125-selected.png) [raw/after/ru-348-620-125-selected.png](raw/after/ru-348-620-125-selected.png) [raw/after/en-390-844-125-placed.png](raw/after/en-390-844-125-placed.png) [raw/after/ru-long.png](raw/after/ru-long.png) [raw/after/en-long.png](raw/after/en-long.png) [raw/browser/ru-auto-buy.png](raw/browser/ru-auto-buy.png) [raw/before.log](raw/before.log) [raw/after.log](raw/after.log) [raw/gallery.html](raw/gallery.html) [raw/freshness.json](raw/freshness.json)

## AC5 · PASS

Сборка Classic и закрытый пилот. Восемь проверок Classic на /home и /prep, включая откат, выключение и другого героя. 684/684 модульных, 8/8 зарегистрированных B4 без retry в итоговом прогоне. 184 пары PNG/JSON, 72 сопоставления до и после.

[raw/baseline.log](raw/baseline.log) [raw/ordinary.log](raw/ordinary.log) [raw/pilot.log](raw/pilot.log) [raw/classic.log](raw/classic.log) [raw/unit.log](raw/unit.log) [raw/browser.log](raw/browser.log) [raw/gallery.html](raw/gallery.html)

## Границы

Chromium с эмуляцией touch, Telegram Back, insets, reduced motion и управлением временем боя. Выдача предложений детерминирована на локальном сервере. Тестовый раннер включает поле через ответ bootstrap. Для before/after использованы закрытые сборки с серверным флагом без query. В Classic проверены подстановки флагов в bootstrap. Выполнены только профильные E2E без приглашений. Полный H24, физические устройства, реальные провайдеры и исследование с новичками вне этапа. Предыдущие сбои проверок разобраны в [problems.md](problems.md).
