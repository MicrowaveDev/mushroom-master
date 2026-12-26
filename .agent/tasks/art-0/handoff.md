# Передача ART-T → ART-P

Цель игрока после первой награды — сразу вернуться в бой или поставить бесплатный фонарь у тропы. Сравнить новую траву с контролем при одной камере и сохранить первенство арены. Не менять обучение, кошелёк, сцену или данные игрока.

Работать по очереди в `/Users/microwavedev/workspace/microwave-hub/mushroom-master/tmp/home-base-sessions/art-0`. Ниже все пути относительно этого корня. Контрольные оригиналы [ART-Q](control.json) только для чтения. Один писатель. Не запускать unit-сюиту поверх активной партии, она создаёт свои файлы в review. Сохранять перед новым запуском предыдущие raw, latest, review, manifests и вердикт в отдельном архиве с UTC. Не повторять успешную операцию при совпадении хешей. Producer травы **удаляет** прежний grass-family/latest перед записью.

1. Координатор назначает отдельного проверяющего промптов, генератора, обработчика и критика. Проверяющий сверяет [контракт](../../../docs/home-base-art.md), IG-1–11, [масштаб](../../../docs/home-field-scale-contract.md), каталог и [передачу BASE-0](../base-0/evidence.md). До генерации открыть JSON кадра, затем PNG через view_image. В [references.json](references.json) массивы objects и grass задают порядок referenced_image_paths. Преобразовать в абсолютные пути в этом клоне, сверить хеши и записать фактическое вложение. Контроль 390 — камера, приоритет света и масштаб. Эскиз двора — соотношение объектов и просветы, куст — крупные массы тени, янтарные грибы — материал. Трава — только тон. Арка задаёт верхнюю границу яркости, не копировать проход и клетчатый центр. Старый фонарь с клетчатой подложкой исключён. Не прикладывать арку, старый фонарь или C. Не создавать героя.
2. Генератор пишет только исходник и журнал в raw. Встроенный Codex Imagegen, без платного API. Один полезный запрос, найти реальный файл, проверить новизну и сохранить исходные байты, UTC, инструмент, точный текст, пути и SHA-256 исходника и референсов. Если файл не получен, сначала искать уже созданный результат, при отсутствии остановиться. Не подменять генерацию скриптом.
3. Обработчик пишет только в изолированное рабочее пространство, отчёты своей сессии и тестовые доказательства. Сверить файлы до и после передачи. Критик ведёт только строки текущих версий в docs/home-field-asset-review.json, сохраняет предыдущие решения. Любая замена байтов требует повторной проверки. Без accepted, approved, атласов, public, изменения очереди героя, push и deploy. Внутреннее решение разрешает только тестирование.

## ART-T

```sh
export PLAYWRIGHT_TEST_BACKEND_PORT=23805 PLAYWRIGHT_TEST_FRONTEND_PORT=23905
W=.agent/home-field-workspace
D=.agent/tasks/art-0
npm run -s game:home-field:next -- --family=grass | diff - "$D/grass-queue.md"
cat "$D/grass.txt"
```

[Точный текст](grass.txt) сохраняет блок Style anchor из очереди, уточняет размер расширения и непрозрачность. transparent_background=false. Один общий источник 1536×1024, минимум 1024×768. Проверить четыре края grass, ориентацию и отсутствие заметного центра. Генератор сохраняет `.agent/home-field-workspace/raw/grass_family_meadow.source.png`. После передачи отдельному обработчику выполнить в чистой review следующие команды.

```sh
npm run game:home-field:produce-family -- --family=grass --candidate
G=$W/candidates/grass-family/latest
IDS=grass_base_01,grass_base_02,grass_flowers_01
HOME_FIELD_ASSET_ROOT=$G npm run game:home-field:validate -- --ids=$IDS --check-files --check-connectors --check-edge-profiles --check-review
HOME_FIELD_ASSET_ROOT=$G npm run game:home-field:grass-family-sheet
HOME_FIELD_ASSET_ROOT=$G npm run game:home-field:adjacency
npm run game:home-field:preview -- --scope=grass
HOME_FIELD_CANDIDATE_ROOT=$G HOME_FIELD_CANDIDATE_IDS=$IDS npm run game:home-field:candidate-evidence
```

Сверить sourceRoot и хеши трёх PNG на листах с outputs манифеста. В adjacency без остальных тайлов судить только заполненные пары травы. Для полной проверки скопировать в отдельную временную папку структуру web/public/home-field/terrain с действующими тайлами, заменив в копии только три файла из G. Повторить adjacency и validate --check-connectors --check-edge-profiles с HOME_FIELD_ASSET_ROOT этой папки. При проблеме сначала попробовать тот же raw с --plan=lower-band, затем --plan=upper-band, архивируя каждый результат. Не обходить блокировку. При равенстве или запрете повторной генерации оставить контроль.

```sh
# Подставить точный путь manifest из вывода producer, не брать произвольный latest.
export ESTATE_GRASS="$W/manifests/produce-grass-family-<UTC>.json"
npm run game:home-field:preview -- --scope=combined --estate
```

Сравнить с [контролем](raw/390-pair.png), проверить одиночные и смешанные повторы, полосы и контраст, оба края и места под объектами. При выборе контроля снять ESTATE_GRASS. Не переносить решение в игру. Прокрутка настоящей карты проверяется с BASE-1/4.

## ART-P

Контрольная пара уже скопирована в `.agent/home-field-workspace/candidates/home-base/latest/`. Повторная генерация только при подтверждённом дефекте. Для сверки оригинальных промптов смотреть JSON рядом с original из control.json в основной копии. Новые задания используют transparent_background=true, один RGBA PNG 1024×1024 на ID.

| ID и точный промпт | Задача | Клетки и опора на карте | Финальный холст и видимая высота |
|---|---|---|---|
| [mushroom_house](mushroom_house.txt) | BASE-4, только замена | 3×2 от (1,0), опора (1794,592), подход (1794,672). От (0,0) обе X равны 1662 | 512², 100 CSS px |
| [mushroom_lantern](mushroom_lantern.txt) | BASE-4, только замена | 1×1 от (0,1), (1530,592), без входа | 256², 56 CSS px, проверять до 96 |
| [oyster_bench](oyster_bench.txt) | BASE-7 отдельно | 1×1 в передней строке на месте фонаря, без входа | 256², пропорции 1,25–1,35:1, вписать в 47×34 CSS px на 348, зазор до дома >3 px |

Мир 2048×1024, сетка 4×2 от (1464,400), шаг 132×96. Опора по центру снизу, занятые клетки непроходимы. Не занимать y=640…800, радиус 28. Видимая альфа >16 для замера, пропорции сохранять. На широком экране умножить высоту на zoom/0,54. Тхалла около 80, свет, блик и тень отдельно. Без ростка.

Обработчик сохраняет новый исходник в raw/home-base/ID.png и результат в candidates/home-base/latest/ID.png внутри W. Только IG-8, premultiplied alpha, свободные поля, без рисования, обрезки ореола порогом или запечённой тени. Передать JSON ESTATE_PROPS с записями только для новых ID по образцу ниже. SHA-256 брать из раздельных журналов генератора и обработчика.

```json
{"oyster_bench":{"source":".agent/home-field-workspace/raw/home-base/oyster_bench.png","sourceHash":"<raw SHA-256>","sha256":"<candidate SHA-256>"}}
```

```sh
export ESTATE_PROPS="$W/manifests/estate-props.json"
npm run game:home-field:preview -- --scope=combined --estate
```

Просмотр выводит путь Estate evidence. Передать его как R командам из [контрольного прогона](evidence.md). Скамья проверяется отдельным кадром bench. Проверить просветы между ножками, края и корни на четырёх фонах, при 1×/2×/4×, DPR 1/2 с записью backing buffer, слева и справа от героя. Сопоставить HUD, ворота и тропу на телефоне и широком экране. Ленту на 348×620 при 125%, движение, свет, обтекание и перекрытия повторить в BASE-4/7 после интеграции. Не выдавать эскиз за игровую приёмку.
