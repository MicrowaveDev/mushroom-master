# H8 · #11 · локальные проверки

База a92abc75fc12a147330906721d2328113d94d52f и изменения по raw/reviewed.sha256. Команды запускать в отдельных копиях по handoff.md. Для каждого PNG сначала открыть одноимённый JSON. Платежи имитировались. Vite предупредил о размере чанков и сочетании импортов ArtifactGridBoard.

## AC1 · PASS

Сравнены исходная страница и пилот. Мицелий слева, споры справа. Текст отделяет монеты забега. Портреты 3:4 на непрозрачном фоне.

raw/before/development-390-wallet.png · raw/pilot/closed-pilot-390-wallet.png · raw/pilot/closed-pilot-1440-wallet.png · raw/frames/375-ru-skins.png

- `bash .agent/tasks/home-field-h8/check.sh before`
- `bash .agent/tasks/home-field-h8/check.sh build`
- `bash .agent/tasks/home-field-h8/check.sh wallet`

## AC2 · PASS

В вебе доступны три провайдера, в имитации Mini App — Stars. Цена и количество повторяются перед оплатой. Проверены ссылки, фокус и ноль запросов покупки до подтверждения.

raw/frames/390-ru-wallet.png · raw/pilot/closed-pilot-375-confirm.png · raw/frames/1440-en-confirm.png · raw/verified.log

- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh build`

## AC3 · PASS

Задержка загрузки, пустой список и повтор, ошибка загрузки, недоступный способ, HTTP 400, отмена и ожидание. Баланс не вырос.

raw/verified.log · raw/browser.log · raw/frames/empty.png · raw/frames/web-1.png · raw/frames/web-2.png · raw/frames/cancelled.png · raw/frames/pending.png

- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh browser`

## AC4 · PASS

Проверены аргументы window.open, openInvoice, ключи, двойной клик и повторный callback. Два локальных webhook с одним charge id дают одно начисление. После ошибки чтения повтор и reload показывают серверный баланс.

raw/frames/web-3.png · raw/frames/paid.png · raw/verified.log · raw/classic.log · raw/unit.log

- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh classic`
- `bash .agent/tasks/home-field-h8/check.sh unit`

## AC5 · PASS

SQLite подтверждает прямую покупку и экипировку без смены героя, XP или canvas. Гача выключена по умолчанию. Макет ответа API проверяет roll, завершение набора, повторы и отмену обмена. Списание, лимиты, истечение срока, гарантии и обмен проверены game:test.

raw/frames/375-ru-low.png · raw/frames/purchase.png · raw/frames/equipped.png · raw/frames/packs.png · raw/frames/rolled.png · raw/verified.log · raw/unit.log

- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh classic`
- `bash .agent/tasks/home-field-h8/check.sh unit`
- `bash .agent/tasks/home-field-h8/check.sh browser`

## AC6 · PASS

RU и EN в трёх размерах. Тач, клавиатура, изменение размеров, reduced motion, отступы Telegram. Один dialog, Escape, имитация BackButton и история возвращают фокус. Проверены прокрутка, поля, центр кнопок и границы стрелки.

raw/frames/390-ru-skins.png · raw/frames/1440-en-skins.png · raw/frames/375-ru-confirm.png · raw/verified.log · raw/browser.log

- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh browser`

## AC7 · PASS

Обычная сборка без mountField, пилот без параметров, dev opt-in, Classic, откат, отключение и неподдерживаемый герой. Маршруты не менялись. В одном запуске ECONNRESET в локальном http-hardening.test.js, см. raw/unit-reset.log. Полный отдельный повтор на тех же исходниках — 675 игровых тестов, 9 сценариев H8, 21 регрессия поля, 5 Classic. Регистрация *.spec.js.

raw/build.log · raw/pilot.log · raw/modes.log · raw/unit.log · raw/browser.log · raw/verified.log · raw/classic.log · raw/pilot/closed-pilot-1440-confirm.png

- `bash .agent/tasks/home-field-h8/check.sh build`
- `bash .agent/tasks/home-field-h8/check.sh unit`
- `bash .agent/tasks/home-field-h8/check.sh wallet`
- `bash .agent/tasks/home-field-h8/check.sh browser`
- `bash .agent/tasks/home-field-h8/check.sh classic`

## AC8 · PASS

Сверены G7 и H1–H7 с историческими версиями, 132 пары PNG/JSON и логи. Хеши от корня Mushroom. Решение независимого ревью фиксируется отдельно в verdict.json после заморозки.

spec.md · handoff.md · raw/input.log · raw/verification.log · proof.py

- `python3 .agent/tasks/home-field-h8/proof.py`
- `shasum -a 256 -c .agent/tasks/home-field-h8/raw/reviewed.sha256`
