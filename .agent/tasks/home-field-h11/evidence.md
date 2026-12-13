# H11 · Проверка #11

Рабочие файлы поверх Mushroom b0aa6720f501f097926e551604214619081e4d97 и core 4a70f67a475f1eee8da4525d51739ad76a488493. Точные байты в raw/reviewed.sha256. Здесь локальные результаты автора. Решение ревьюера отдельно в verdict.json.

Из корня Mushroom на APFS для новой съёмки в чистом каталоге доказательств выполнить последовательно

```sh
f=.agent/tasks/home-field-h11
for suite in before core unit rewards browser build
do
  bash "$f/check.sh" "$suite" || exit 1
done
python3 "$f/proof.py"
```

Для повторной проверки существующего комплекта без перезаписи использовать только proof.py и shasum -a 256 -c .agent/tasks/home-field-h11/raw/reviewed.sha256. Временные копии с отдельной SQLite удаляются при выходе. У каждого PNG одноимённый JSON. Сначала читать его. Логи, снимки и черновики локальны.

| AC | Итог | Доказательства в raw/ |
|---|---|---|
| AC1 | PASS | input.log, proof.log, before/ и pilot/. 13 входных решений и манифестов с проверкой заменённых исходников в Git. 12 исходных кадров интерфейса. |
| AC2 | PASS | rewards/round-sheet-*, challenge-end, browser.log, journal/*-replay. Одна панель поверх остановки, прогресс при наличии, сравнение, раскрытие и сворачивание, фокус. История возвращает фильтры и прокрутку. |
| AC3 | PASS | rewards/{recap-375,breakdown,empty,abandoned,challenge,winner}, unit.log. Сверка GET и bootstrap, в том числе 70 → 64 при сохранении пика 70. Пустой список задан подменой ответа. |
| AC4 | PASS | rewards.log, rewards/{returned,again,retry,home}, browser.log. Соло 5 готовностей, вызов 7, по одному событию открытия достижений, ноль самопроизвольных стартов. Соло 5 спор и 25 мицелия, вызов 32 и 95 против 9 и 55. Обновление страницы, HTTP и SSE, повтор после 409, возврат к рецептам, отмена выхода и слияние. |
| AC5 | PASS | modes.log, pilot/{motion-*,closed-pilot-*}, rewards/{round-sheet-*,recap-*}. Две серии по 5 кадров и отдельная проверка отсутствия анимаций. RU/EN 375, 390, 1440. Проверены попадание по центру, размеры, границы, insets, resize, Tab, Escape, Back и Telegram mock. |
| AC6 | PASS | build.log, pilot.log, modes.log. npm run game:start, авторизация и /home?field=1. Preview closed-pilot без query, обычный Classic даже с query, принудительный откат, неподдерживаемый герой и отключение через ответы bootstrap. |
| AC7 | PASS | core.log 532, unit.log 675, rewards.log 4, browser.log 54. Оба варианта game:build. Playwright подхватывает *.spec.js. См. check.sh для точных фильтров и docs/user-flows.md для маршрутов. |

Проверены профильные e2e, не весь набор Playwright. Остальные ограничения и порядок интеграции в handoff.md.
