# A5 · 878a4da / ffd5d2f

[Галерея](raw/gallery.html) · [Диагностика](problems.md) · [Передача](handoff.md)

## AC1 · PASS · builds core unit frames after

685/685 после повтора, 539/539 ядро, 5/5 серверные, 8/8 Classic. Проверены прямой запрет при откате, состав JS/CSS и оригиналы PNG.

[ordinary.log](raw/ordinary.log) · [pilot.log](raw/pilot.log) · [catalog.log](raw/catalog.log) · [classic.log](raw/classic.log) · [unit.log](raw/unit.log) · [core.log](raw/core.log) · [frames.log](raw/frames.log) · [recap/ru-ordinary.png](raw/recap/ru-ordinary.png)

## AC2 · PASS · browser repeat after

50 E2E и два отдельных повтора рамок. Навигация, облики, пополнение, экипировка и XP. В закрытой сборке без query два входа и локальная примерка без записей.

[browser.log](raw/browser.log) · [repeat.log](raw/repeat.log) · [after.log](raw/after.log) · [wallet/1440-en-catalog-thalla.png](raw/wallet/1440-en-catalog-thalla.png) · [after/ru-grid.png](raw/after/ru-grid.png)

## AC3 · PASS · after

60 состояний примерки на пяти размерах и двух масштабах RU/EN. В каждой шесть целей ≥44 px, проверены центры, фокус, возврат, уменьшенное движение и отступы.

[after/checks.json](raw/after/checks.json) · [after/ru-348-125-A.png](raw/after/ru-348-125-A.png) · [after/en-1440-125-B.png](raw/after/en-1440-125-B.png) · [after/ru-long.png](raw/after/ru-long.png) · [after/en-loading.png](raw/after/en-loading.png) · [after/en-error.png](raw/after/en-error.png) · [after/en-empty.png](raw/after/en-empty.png) · [after/en-missing.png](raw/after/en-missing.png)

## AC4 · PASS · after frames

Отмена и возврат без автопокупки. 12 → 15, HTTP 409, затем новый ключ. Повтор с тем же ключом после потери запроса. Двойной клик, потеря ответа, сверка, отказ применения 403 и повтор. 50 → 35 один раз. Нет версии — 409.

[after.log](raw/after.log) · [frames.log](raw/frames.log) · [after/ru-confirm.png](raw/after/ru-confirm.png) · [after/ru-stale.png](raw/after/ru-stale.png) · [after/en-reconcile.png](raw/after/en-reconcile.png) · [after/ru-refused.png](raw/after/ru-refused.png) · [after/ru-owned.png](raw/after/ru-owned.png)

## AC5 · PASS · devices

Два контекста и вкладка, ответ 200 удержан после списания дольше клиентского таймаута, сеть выключена 66 235 мс, процесс Express заменён с сохранением SQLite. Другой клиент подтверждает тот же товар, вкладка повторяет после восстановления. Одна связанная с выдачей строка −12, баланс 38. До применения слот пуст, затем один. Второй аккаунт без прав и расходов.

[devices.log](raw/devices.log) · [devices/offline.png](raw/devices/offline.png) · [before/en-preview.png](raw/before/en-preview.png) · [return/en-preview.png](raw/return/en-preview.png)

## AC6 · PASS · devices frames

Один досрочно завершённый забег до и после. Смена Thalla → Lomie → Thalla, новые сессии, A в bootstrap и на итогах, C → A дважды бесплатно. Серверный тест сохраняет бесплатно полученную B при смене цены.

[devices.log](raw/devices.log) · [frames.log](raw/frames.log) · [before/ru-recap.png](raw/before/ru-recap.png) · [return/ru-recap.png](raw/return/ru-recap.png) · [before/ru-preview.png](raw/before/ru-preview.png) · [return/ru-preview.png](raw/return/ru-preview.png)

## AC7 · PASS · recap

540 состояний. Три исхода × три рамки × три раскрытия × пять размеров × два масштаба × две локали. Проверены координаты заголовка между рамками, действия и границы, отсутствие внешних предметов, B → C → чистый кант, возврат B и повтор боя. Для победы в локальной SQLite увеличен запас жизней. Матрица использует тестовые записи владения.

[recap.log](raw/recap.log) · [recap/checks.json](raw/recap/checks.json) · [recap/ru-348-cleared-A-stats-125.png](raw/recap/ru-348-cleared-A-stats-125.png) · [recap/ru-348-eliminated-B-awards-125.png](raw/recap/ru-348-eliminated-B-awards-125.png) · [recap/ru-1440-cleared-C-closed-125.png](raw/recap/ru-1440-cleared-C-closed-125.png) · [recap/ru-fallback-C.png](raw/recap/ru-fallback-C.png) · [recap/ru-plain.png](raw/recap/ru-plain.png) · [recap/en-restored.png](raw/recap/en-restored.png)

## AC8 · PASS · devices after recap browser

493 пары. Сверка PNG с JSON, размером viewport и диагностикой, исходники и сборки в манифесте.

[gallery.html](raw/gallery.html) · [before/en-recap.png](raw/before/en-recap.png) · [return/en-recap.png](raw/return/en-recap.png)

## Визуальная оценка

На 348 px при 125% галочка остаётся у C, контур и подпись выделяют примерку A. Название B переносится в три строки при удлинении. Миниатюры A и B на таком размере трудно различить по одному орнаменту. Подписи и крупный образец существенны. На экране подтверждения суммы читаются по правой оси. Перед решением о цене стоит согласовать склонение валюты в тестовой подписи «12 Споры». На первом кадре return/ru-preview фон поля ещё однотонный, окно загружено. Сравнение итогов на 390 показывает одинаковые суммы и кнопки в том же забеге. На 1440 украшение C следует за панелью. На 348 с раскрытыми наградами середина прокручивается, низ доступен, фонарь остаётся у Тхаллы. Оценка относится к Chromium.

## Повтор

Из корня отдельной копии на той же базе с зависимостями и ассетами, без .env и старого raw. Перенести скрипты и документы задачи, raw/.gitignore. Запускать по очереди. Набор browser использует зарегистрированные тесты home-field-test с bootstrap и локальный макет A1, исключает challenge. after, devices и recap используют собранный closed-pilot без query. repeat отдельно повторяет обе локали макета. Номера портов 4615/4715/4815. Проверенные файлы текущей копии не перезаписывать.

```bash
set -e
f=.agent/tasks/home-field-h18-5
for mode in builds core unit frames after devices recap browser repeat; do
  env -i HOME="$HOME" PATH="$PATH" bash "$f/run.sh" "$mode"
done
python3 "$f/verify.py" --seal
shasum -a 256 -c "$f/raw/reviewed.sha256"
```
