# Окна поляны · A · #11

[План и замечания M01–M18](../../../docs/home-menu-plan.md) · [40 кадров игрового клиента](../../home-field-workspace/home-base-review/menus-a/index.html) · [Команды и результаты по критериям](evidence.json)

Версия клиента `669442c`. Выбор владельца применён ко всем окнам поляны, включая «Обзор». Для Библиотеки выбран W2. Вкладки Журнала закреплены, на широком экране панель открывается справа. Книга и повтор используют дополнительную ширину. При включённом уменьшении движения переходы сокращены.

## Проверки поведения

| Критерий | Что проверено | Журнал прогона и снимки |
| --- | --- | --- |
| AC1 | M05, M06, M09, M11, M18. Панель A, вкладки Журнала без сдвига, статус, награды, возврат из повтора к фильтру. | [integrated](raw/logs/integrated.log) · [verified](raw/logs/verified.log) · [375-ru-overview](raw/journal/375-ru-overview.png) · [375-ru-awards](raw/journal/375-ru-awards.png) · [375-ru-history](raw/journal/375-ru-history.png) · [375-ru-replay](raw/journal/375-ru-replay.png) · [1280-ru-overview](raw/journal/1280-ru-overview.png) |
| AC2 | M13. Тёмная статья, круглый портрет по центру, оригинал целиком по нажатию. Возврат в статью, переходы по рецептам. | [bookFinal](raw/logs/bookFinal.log) · [verified](raw/logs/verified.log) · [375-ru-article](raw/book/375-ru-article.png) · [375-ru-portrait](raw/book/375-ru-portrait.png) · [375-ru-recipe](raw/book/375-ru-recipe.png) |
| AC3 | M02, M03, M10. Сохранение настроек, повтор выбора бойца в окне, входящий вызов, друзья и рейтинг. | [panels](raw/logs/panels.log) · [bridge](raw/logs/bridge.log) · [375-ru-settings](raw/panels/community/375-ru-settings.png) · [375-bell](raw/panels/community/375-bell.png) · [375-retry](raw/squad/375-retry.png) |
| AC4 | M12. Выбранные боец и облик сохраняются при переходе из примерки в магазин и к пополнению. | [bridge](raw/logs/bridge.log) · [430-skins](raw/squad/430-skins.png) · [430-shop](raw/squad/430-shop.png) · [430-topup](raw/squad/430-topup.png) |
| AC5 | M01, M04. Товар, стоимость и остаток, подтверждение пакета, владение и примерка рамок, восстановление после потери ответа. | [shop](raw/logs/shop.log) · [bridge](raw/logs/bridge.log) · [375-ru-low](raw/shop/375-ru-low.png) · [375-ru-topup-menu](raw/shop/375-ru-topup-menu.png) · [375-ru-bundle-menu](raw/shop/375-ru-bundle-menu.png) · [375-ru-frame-topup](raw/shop/375-ru-frame-topup.png) |
| AC6 | M07, M08, M17. Действия на поляне, Журнал у дома и отдельный жест для закрытия подсказки у ворот. | [forest2](raw/logs/forest2.log) · [verified](raw/logs/verified.log) · [375-ru](raw/forest/375-ru.png) · [yard](raw/forest/yard.png) · [arena-message](raw/forest/arena-message.png) · [journey-message](raw/forest/journey-message.png) |
| AC7 | M14. Доступный запас, перенос предметов и возврат из двора. | [yard](raw/logs/yard.log) · [1280-move](raw/editor/1280-move.png) · [continue](raw/return/continue.png) |
| AC8 | M15. Отмена выхода со штрафом в Мастерской при увеличенном тексте, восстановление старта при сбое связи. | [verified](raw/logs/verified.log) · [insets-348](raw/workshop/insets-348.png) · [penalty](raw/workshop/penalty.png) |
| AC9 | M16 и H3. Переход через Классику и возврат в тот же первый раунд без повторного старта. | [navFinal](raw/logs/navFinal.log) · [375-classic](raw/navigation/375-classic.png) · [1440-classic](raw/navigation/1440-classic.png) |
| AC10 | Регрессии логики клиента и игры. | [unit2](raw/logs/unit2.log) |

Локальные прогоны Playwright частично пересекаются. В отдельных копиях агенты проверили Библиотеку (6/6), Магазин (25/25), сообщество и Отряд (28/28). После объединения отдельно проверены переход между Отрядом и Магазином и рамки (5/5), двор (26/26), Forest Edge (1/1), книга (6/6). Заключительная выборка с книгой, окнами, навигацией, восстановлением и Мастерской прошла 18/18. После добавления ожидания картинок Классики повторена навигация на четырёх ширинах. Модульные тесты прошли 736/736.

В ходе проверки уточнили ожидания тестов при сбое чтения и сохранении языка. В [первом общем прогоне](raw/logs/integrated.log) два офлайн-сценария прошли с повторной попытки, а русская Мастерская выходила за экран при ширине 348 px и тексте 125%. Исправили ширину заголовка раунда и перенос, затем [уточнили проверку пробела](raw/logs/finish.log). [Повторная проверка RU и EN](raw/logs/verified.log) прошла без повторных попыток.

## Проверки отображения

Сверены размещение панели, вкладок, доступность отмены, кадрирование и возврат к статье. Для всех 40 кадров галереи проверены парные JSON, загрузка изображений, отсутствие горизонтального переполнения, прокрутки документа и срабатываний детектора служебных кодов. Манифест связывает каждый кадр с исходным снимком и SHA-256. Снимки, исходные JSON и логи хранятся локально. Команды запускаются из корня игры с локальными данными. Для двора кадры берутся из `.agent/tasks/base-9/raw/pilot` и `.agent/tasks/base-8b/raw/return`, для поляны из результата forest-edge.

Проверки проводились с тестовыми профилями и имитацией Telegram и платежей. Полный набор E2E, физическое устройство, реальные списания и тестирование с игроками в эту проверку не входят. Выкатки нет.
