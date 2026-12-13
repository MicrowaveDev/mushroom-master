# H6-fix · Проверки владельца · #11

База b14ddac4088815833a56fefa37f65c5bc2bc3fce, итог в raw/reviewed.sha256. Команды из корня Mushroom в отдельной копии, см. handoff.md. Кадры closed-pilot читать по JSON перед PNG.

## AC1 · PASS

H13 CHANGES, 5246 хешей, и H12-fix PASS, 99. На базе при возврате 2 доступных диалога на всех размерах. На 390×844 пересечение меню с кнопкой 894.125 и заголовком 3238.4375 CSS px². На 375×667 обе площади также положительны, на desktop обе нулевые.

`bash .agent/tasks/home-field-h6-fix/check.sh before`

raw/inputs.log raw/before.log raw/before/ raw/proof.log

## AC2 · PASS

Дважды удержан ответ настоящего bootstrap на 450 мс с противоположным replayPending в старом кэше. До ответа нет кэша, диалогов и canvas. До принятия pending=true, после подготовки и ready/unready по SSE false. Один accept, ноль start при вызове, исходный id.

`bash .agent/tasks/home-field-h6-fix/check.sh build`

tests/game/tutorial-journey.js raw/build.log

## AC3 · PASS

Меню на первом доступном кадре, Friends, пик один dialog, один и после появления canvas. Escape возвращает меню, Back возвращает home_start, кнопка продолжения и закрытие доступны. Подсказка закрывается.

`bash .agent/tasks/home-field-h6-fix/check.sh build`

raw/build.log raw/build/*-{friends,settled,home}.{json,png} web/src/home-field/FieldWindow.js web/src/main.js

## AC4 · PASS

После покупки и выбора Иглы нет конкурирующей подсказки. Escape возвращает place_artifact, шаг ещё не записан просмотренным. Повторный выбор и авторазмещение открывают automatic_artifacts. Skip сохраняется, Ready доступна.

`bash .agent/tasks/home-field-h6-fix/check.sh build`

raw/build.log raw/build/*-{placement,selection,restored,placed}.{json,png} tests/game/tutorial-journey.js

## AC5 · PASS

12 пар до и 28 после. Chromium RU touch 390×844 и 375×667, EN 1280×800 и 1440×900. Проверены размер, hit testing, отсутствие горизонтального переполнения, пропавших картинок и необработанных статусов.

`bash .agent/tasks/home-field-h6-fix/check.sh before` `bash .agent/tasks/home-field-h6-fix/check.sh build`

raw/before/ raw/build/ raw/proof.log measure.mjs

## AC6 · PASS

Обе сборки успешны. Закрытый пилот без флага. game:test 678, game:test:e2e 14 + 35 + 25, включая строгие H6 и H9. Независимая оценка отдельно в verdict.json.

`bash .agent/tasks/home-field-h6-fix/check.sh build` `bash .agent/tasks/home-field-h6-fix/check.sh unit` `bash .agent/tasks/home-field-h6-fix/check.sh session` `bash .agent/tasks/home-field-h6-fix/check.sh field` `bash .agent/tasks/home-field-h6-fix/check.sh classic`

raw/build-ordinary.log raw/build-pilot.log raw/unit.log raw/session.log raw/field.log raw/classic.log

Финальная проверка python3 .agent/tasks/home-field-h6-fix/proof.py. После прогонов групп e2e увеличен правый отступ у текста над Continue на 12 px. Обе сборки и четыре полных маршрута closed-pilot повторены с этим отступом. В раннем измерении resetDevDb совпал с записью настроек. Для итоговых запусков тест ожидает сохранения и сетевого покоя перед сменой игрока. При открытии первого меню ожидания покоя нет.
