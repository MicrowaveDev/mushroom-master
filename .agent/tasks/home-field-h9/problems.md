# H9 · Review 1 · CHANGES

review_h9 проверил 331 файл манифеста 00f6bc1d3721369ec381d3c18e8327f0f30891d9c8fdbf39c91e5f947095cf43 и повторил proof.py. AC1, AC2, AC4–AC8 PASS. AC3 FAIL, P2.

В web/src/components/prep/ShopZone.js на прежней строке 103 посмотреть доступное имя Root Shell до и после раскрытия Details. Видимые на raw/pilot/closed-pilot-1440-en.png Armor +5 и Speed -1 отсутствовали в aria-label. Также терялись число ячеек и метка предмета героя. Скринридер должен получать локализованные значения в обоих состояниях.

В offerLabel добавлены statRows, slotCount и characterItem из той же публичной модели, что использует ядро. В tests/game/home-field-workshop.spec.js проверяются доступные имена панциря и сумки в компактном и развёрнутом режиме. Повторная проверка в raw/workshop.log и verdict.json.
