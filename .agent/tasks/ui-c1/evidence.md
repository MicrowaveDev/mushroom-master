# C1 · проверка автора

База до 7012552. После fc4838e + пять файлов из [handoff](handoff.md), ядро 7b83209. Версия зафиксирована в raw/reviewed.sha256, сборки в raw/bundles.sha256. [Галерея с JSON](raw/gallery.html). Команды из корня с f=.agent/tasks/ui-c1 в изолированном окружении, как в handoff.

| AC | Результат и проверка |
|---|---|
| AC1 | Статистика и состояние забега над профилем, основной ранг и шкала над правилами, история сезона в details. В истории выделен счёт, в записи первым стоит исход. bash "$f/run.sh" before и after. Сравнить raw/before/ru-348-620-100-Overview.png и raw/after/ru-348-620-100-Overview.png, raw/after/ru-390-844-100-Season.png, raw/after/en-1440-900-125-History.png. |
| AC2 | Для 125% длинные displayName и username подставлены в ответ локального bootstrap. Числа на одной линии, статистика целиком в окне. Точки 22/24 из 25 и пик 41 заданы для воспроизводимости форм. bash "$f/run.sh" after, raw/after/ru-348-620-125-Overview.png, raw/after/ru-348-620-125-Season.png, raw/after/en-375-667-125-Season.png. bash "$f/run.sh" unit проверяет формы 0, 1, 2, 5, 11, 12, 14, 21, 24, 111 для обеих локалей. |
| AC3 | bash "$f/run.sh" browser. Реальная локальная история из десяти забегов, фильтры, 3 раунда, одиночная запись и повтор, браузерный Back, Telegram Back, Escape, восстановление scrollTop и фокуса, возврат Home к той же сцене. Проверяется отсутствие записей при чтении и неизменность достижений. raw/flow/390-ru-history.png, raw/flow/390-ru-record.png, raw/flow/1440-en-awards.png, raw/flow/1440-en-replay.png, raw/menu/390-ru-menu.png. |
| AC4 | before и after дают по 100 кадров. RU/EN × 5 размеров × 100/125% × обзор, сезон, награды, история и запись. Проверены отступы, попадание в видимые цели, переполнение элементов, загрузка изображений, reduced motion. bash "$f/run.sh" browser добавляет touch, клавиатуру, фокус, resize, загрузку, 503 и повтор, пустой список и недоступный бой. raw/flow/375-empty.png, raw/flow/390-ru-loading.png, raw/flow/390-ru-retry.png, raw/flow/1440-en-unavailable.png. |
| AC5 | [Граница B2](handoff.md#ac5--b2). Проверить git diff fc4838e -- web/src/home-field/FieldJournal.js. JournalLayout и ReplayScreen без изменений. bash "$f/run.sh" browser, raw/flow/390-ru-finish.png и raw/flow/1440-en-bags.png. |

В after обычный game:build проверен на отсутствие CSS пилота, затем game:build -- --mode closed-pilot на /home без query. Обе локали проходят обычный Classic и три варианта отказа допуска. Сервер локальный, флаги отката подставлены в ответ. В home-field-journal.spec.js используется home-field-test, включение серверного флага в тестовом bootstrap без query. Общие регрессии могут пользоваться playground. Проверки выполнялись в Chromium. Так как бой случайный, счёт на исходных и итоговых кадрах может различаться.

Предварительный raw/preview-browser.log подтверждает 23 проверки, включая HUD, до изменения порядка профиля. После перестановки повторены профильный набор, навигация, окна и поверхности. Сохранены исходные логи и итоговые кадры, в том числе меню с новой шестёркой. Замечания авторской проверки в problems.md.

Итоговая версия прошла 679/679 game:test, 15/15 профильных E2E без повторных запусков отдельных тестов, обе сборки и восемь проверок Classic. Всего 289 пар PNG/JSON.
