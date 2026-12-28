# Артефакты Мицелиума · ревизия 131 предмета

База main 5c72fd23. Координатор ведёт этот план, интеграцию и публикацию Git. Две исходные незарегистрированные папки base-8-trees и base-8a не трогаем. Без деплоя, изменений баланса, идентификаторов и масок. Все авторы и ревьюеры читают AGENTS.md, руководство хаба ui-design-review.md, design-requirements.md, artifact-bitmap-todolist.md, artifact-image-reference.md и artifact-image-style-prompt.md. Проверяем узнаваемость при покупке, размещении и разборе боя. Сравнение PNG из b5d09dd3 и родителя показало деградацию застёжки и кольца. Совпадение 42 файлов из 54 требует проверки каждого. Контрольный образец — Споровая игла.

| Этап | Ответственный и границы | Условие перехода |
|---|---|---|
| ITEM-1 | Аудитор, только docs/artifact-audit.md | Ровно по строке на ID, наблюдение, лор, решение keep / restore / refine / redraw / both. Для 42 сверить оригинал и результат, отдельно проверить малый размер. |
| ITEM-2 | Редактор параллельно с 1, требования и инструкции | Единые правила формы, происхождения, прозрачности и обработки, одинаковые для автора и ревьюера. Проверить ссылки и конфликты с инструментами. |
| ITEM-3 | Координатор после 1, только обоснованные восстановления | Сопоставить PNG с b5d09dd3^, проверить на тёмном и светлом фоне. Передать оставшиеся дефекты в 4C. |
| ITEM-4A | Художники после 1 и 2, отдельные кандидаты в локальном workspace | Несколько направлений на застёжке, кольце, урне, сумке и мешочке. Сохранить исходники, проверить предмет отдельно и среди соседей. |
| ITEM-4B | Координатор и владелец | Показать варианты, зафиксировать выбор и визуальный эталон до распространения на каталог. |
| ITEM-4C | Художники после 3 и 4B, непересекающиеся ID по семействам | Для каждого refine, redraw, both и неудачного восстановления создать новый рисунок с опорой на лор и эталон. Без лимита по числу проблемных ID. |
| ITEM-5 | Независимый ревьюер после каждой партии | Проверить все замены на 32/38/48/64 px и в магазине. Непринятые вернуть автору. Сохранить историю версий и решение на ID. |
| ITEM-6 | Координатор после 5, интеграция | Проверить 131 ID, provenance, coverage --all, штатные листы и миниатюры, сборку, RU/EN, телефон и десктоп в магазине, сетке, бою и хронике. Нет потери деталей, обрезки, подмены или дефектов прозрачности. |
| ITEM-7 | Координатор, документация и рабочие инструменты | Убрать устаревшие шаги без потери совместимости архива. Тесты, сверка решений по 131 ID, журнал оставшихся ограничений и очистка временных деревьев. |

Не приписываем владельцу несуществующее одобрение. Кандидаты хранятся отдельно до приёмки. Не использовать платные внешние API. Оригиналы доступны по Git SHA. Блокировки и итоги фиксируем по мере выполнения.

## Журнал
- audit · 01a2bdfb-47d0-7493-ad35-adc35c099dac · /private/tmp/mm-items.U5YdrmBG/audit · 39abdf3d
- rules · 01a2bdfb-4995-7b42-8066-ffb415ec63a8 · /private/tmp/mm-items.U5YdrmBG/rules · 39abdf3d
- tools · 01a2bdfb-b2a7-76f2-a090-b6f3f23e6552 · /private/tmp/mm-items.U5YdrmBG/tools · 39abdf3d

Ревью item_plan_review принято. До регистрации замен переносим из ITEM-7 в ITEM-2 поддержку явного списка ID, изолированных кандидатов, native alpha и реального решения с SHA, источником и датой. Редактор rules отвечает за документы, tools за скрипты и тесты. Неизменные записи остаются историческими. Сверяем ID с game-data.js. После ITEM-4B перепроверяем keep, принятые пилоты повторно не производим. Для ITEM-6 включаем game:artifacts:sheet -- --validate-only, game:artifacts:thumbnail-review, tests/web/artifact-render.test.js, game:test:screens, проверку поворота сумок и хроники 38 px.
- qa · координатор · /private/tmp/mm-items.U5YdrmBG/qa · 39abdf3d · Playwright 49361/49362, изолированная БД.
- form · 01a2be00-3f70-76c2-a7f2-751b61f13dca · /private/tmp/mm-items.U5YdrmBG/form · 428654d0
- lore · 01a2be00-4167-7981-b2ab-5e2fe1175293 · /private/tmp/mm-items.U5YdrmBG/lore · 428654d0

По пяти пилотам уже получена независимая оценка, поэтому эскизы 4A начинаем параллельно с оформлением полного реестра. Правила ITEM-2 b46a2900 включены как 428654d0. Рисунки пока только в raw отдельных деревьев. Восстановлены отдельные копии 42 исходников из 756ab8d2 в локальном review/items-5c72fd23/previous. До интеграции сверены 131 ID, 7 тестов рендера, проверка контактного листа и 2 сценария Playwright на 320/375/1280 с подстановкой двух старых PNG в настоящем магазине.

## ITEM-4B · Живые реликвии

Владелец выбрал Б, с доработкой застёжки. Эталон на этапе выбора — локальная галерея `.agent/artifact-image-workspace/review/items-5c72fd23/index.html`, колонка Б. Образец формы и проработки — янтарная сумка с пластинками под клапаном, узлом в виде капли со спорой. Образец отрицательного пространства — просвет кольца с фиолетовой и золотой дугами. Сохранять ясную тёмную обводку, крупные плоскости, лёгкую асимметрию, биологический материал и узнаваемую функцию. Не копировать оранжевый цвет, волнистый клапан, споры и позолоту на весь каталог. Менять палитру по роли, материалу и герою.

[Аудит](artifact-audit.md) сверён с 131 игровым ID. 61 keep, 15 restore, 48 refine, 3 redraw, 4 both. Восстановлены только 15 restore в 95342a03 после независимого просмотра. 116 соседних записей идентичны исходным. У четырёх both оригиналы служат референсами. Пять пилотов включают четыре из очереди на 55 и контрольную янтарную сумку. Сессия lore повторяет застёжку с крючком и расширяет плечи урны для сетки 2×2. Распределяем остальные 51 ID по непересекающимся спискам. До прохождения проверки рисунки остаются кандидатами.

### ITEM-4C · партии от bf984d45
- gear · 01a2be08-9397-7310-9656-884bdbb3ed0a · /private/tmp/mm-items.U5YdrmBG/gear · amber_resin_shield ferment_glass_bracer flashcap_knee_guard voidglass_pauldron bark_plate stone_cap hyphae_corset_lace settling_guard
- wild · 01a2be08-9f45-7d80-b040-3f23029cf87d · /private/tmp/mm-items.U5YdrmBG/wild · fang_whip spore_burst_arrow heartwood_splinter_bow deadwind_arrow ramaria_snare rainpuff_mine kirt_black_wind_bowchip kirt_rainpuff_quiver kirt_mantrap_claws
- relic · 01a2be08-963f-7b23-85ea-7f5476552e73 · /private/tmp/mm-items.U5YdrmBG/relic · dalamar_dead_gate_seal dalamar_throne_splinter obsidian_throne_chip root_ash_censer soft_ash_hourglass dalamar_ashen_shard entropy_shard dust_veil
- fusion · 01a2be08-9a45-7940-baee-a94c3a11605e · /private/tmp/mm-items.U5YdrmBG/fusion · abyss_bow_knot riftpuff_snare memory_flash_tendon ramaria_throne_snare thalla_sacred_thread lomie_crystal_lattice thalla_gold_oyster_crown thalla_golden_veil_pin lomie_mirror_route_map
- spore · 01a2be08-9818-7773-b184-dd99b6e8757d · /private/tmp/mm-items.U5YdrmBG/spore · morga_bellstrike_calyx shock_puff thunder_gill spark_spore afterimage_cap morga_flash_seed morga_afterimage_crown haste_wisp measured_strike
- craft · 01a2be08-9cdb-7063-a3b4-302cf16ec515 · /private/tmp/mm-items.U5YdrmBG/craft · axilin_ginger_overdrive ferment_sea_pearl gingerroot_filter overpressure_retort moss_ring starter_bag trefoil_sack mycelium_vine
