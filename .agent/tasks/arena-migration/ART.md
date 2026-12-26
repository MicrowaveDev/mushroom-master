## ART · ROSTER-1 · Волна 0

`mushroom-master main 01104c5`, core `ffd5d2f`. **6 героев, 15 обликов, 15 портретов, 1 полевой комплект для закрытого пилота, 0 полных боевых комплектов.**

Состав подтверждён `app/server/game-data.js:2343,2615` и `web/src/replay-portrait-config.js:27–55`. Исторический `axylin` → `axilin` (`legacySlug`, строка 2395).

### Матрица

Профили `app/shared/character-styles/<id>.json`, портреты `web/public/portraits/<id>/`. Все доступны из Git. Ниже префиксы SHA-256. D = `default.png`, 1024×1536. Профиль указан в байтах.

| ID | Профиль | Портреты, размер и SHA | Поле / бой |
|---|---|---|---|
| thalla | 501 · 138db4a3a7 | D 114acdb63c, 1.jpg 1706×2560 20616a4e26, 2.jpg 768×975 b290b02d19 | Пилот / прототип |
| lomie | 635 · 632dd0b97b | D 654e3b5acf, 1.jpg 1706×2560 f81981bd0d, 2.jpg 2018×2415 63861a8460 | Отсутствует / прототип |
| axilin | 270 · 7a3bfd35eb | D bd7dc27a3e, 1.jpg 1804×2560 da0155c1ab, 2.png 1024×1536 176bad2390 | Оба отсутствуют |
| kirt | 291 · 863d505a0b | D 3c6fee441a, 1.jpg 998×1280 6925a5ed23 | Оба отсутствуют |
| morga | 306 · fca636c0ab | D 18b501881f | Оба отсутствуют |
| dalamar | 325 · e6479bed72 | D 9d6c47c9df, 1.jpg 2145×2560 d11826606e, 2.png 1024×1536 9eb9bf34c4 | Оба отсутствуют |

Статусы прототипов относятся к D. Для всех девяти альтернативных обликов отдельные спрайты и подтверждённые соответствия отсутствуют. Пилот показывает одну Тхаллу независимо от облика.

### Фактические загрузки

- `web/src/home-field/eligibility.js:17` допускает только Тхаллу из состава. `mountField.js:61–95,192–205` загружает DEV `web/src/home-field/dev/thalla-draft.png` (512×256, 4a55ad5004), в сборке — `/home-field/atlases/main.json`. `web/home-field-pilot.js:19–30` упаковывает тот же проверенный черновик. Четыре направления ↓↑←→, по 2 стойки и 6 шагов. Принято только для пилота.
- **Заменить** `web/public/home-field/characters/thalla/spritesheet.png` (512×256, 404cb25e7d), статус rejected. `_placeholder/spritesheet.png` (3e086c8ce3) непригоден. Остальные пять missing в `app/shared/home-field/home-field-assets.json:1089–1304`.
- H10 `web/src/components/ReplayDuel.js:151` использует `fighter.imagePath` с обеих сторон. Боевых листов нет. H11 `web/src/home-field/recap/thalla-{cleared,eliminated}.png` — отдельные итоговые иллюстрации.

### Пригодные локальные исходники

Относительно `.agent/home-field-workspace/`, вне чистой копии:

- `raw/art-q-v1/thalla.png` 1774×887 8f9bdc2100 → `candidates/art-q-v1/latest/C.png` 1024×512 d40b8c7eb6. ART-Q2 C, 32 кадра 128². Оба профиля пригодны для стойки и шага, боевые фазы отсутствуют.
- `arena-c2-battle/variants/lomie/lomie-light.png` 1536×1024 10396169ba → `arena-c2-battle/A2/assets/lomie-128.png` 768×128 d80d13a11f. Справа лицом влево, стойка, перенос веса, два шага, атака, отдача. Нет противоположной стороны, защиты и полного замаха.
- Проверен макет `arena-c2-battle/hits/selected.png`. Архив портретов `.agent/tasks/telegram-autobattler-v1/raw/screenshots/04-bubble-review-<id>.{png,json}`, у всех шести `brokenImages: []`.

Свежие браузерные проверки и приёмка качества не проводились. Изменений, генерации, расходов и запуска следующей волны нет.
