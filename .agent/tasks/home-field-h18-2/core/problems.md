# A2 · замечания ядра

## AC1 · разделение портретов и рамок · P2 · CHANGES → исправлено

Первое независимое ревью /root/review. Манифест 0456332f80d02dd90dcfc5a95783729800395ea896b0a28a1e6bc6bd51eb9a18. AC1 FAIL, AC2–AC7 PASS по 8 файлам, 9 доказательствам, 34 повторённым тестам и логам 538/538. Исходные материалы локально в raw/round1.

В src/server/ports/mushroom/economy/asset-service.js:475,578–586,615–622 передать в ASSET_GACHA_PACK_OVERRIDES_JSON набор season_1_portraits с items из frame.one, rarity common, dropWeight 1. Для x с активной frame.one вызвать getAssetPacksForPlayer. Получена рамка с ownedCopies 1 и probability 1 несмотря на invalid. Розыгрыш и сжигание уже отклонялись. Подтверждено с двумя элементами в raw/round1/repro.log, вероятность 0.5. Ожидается отсутствие всего такого набора в списке игрока и шансах.

Фильтр целых наборов перед формированием ответа и 404 в обоих методах шансов. Сохраняем исходные элементы для диагностики и отказа операций. Регрессия в tests/window-frames.test.js, тест AC1 a malformed pack, проверяет и override, и строки адаптера БД. Повтор node --test tests/window-frames.test.js, 7/7. Итог повторного ревью в verdict-core.json.
