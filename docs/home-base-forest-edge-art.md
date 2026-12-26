# Лесная опушка · локальная графика

Для проверки поляны с Тхаллой и [двором А](../tests/game/home-base-yard.js) в сборке `home-field-test` используйте [строгий набор FIELD-1](../tests/game/home-base-art.js). Вызовите `const files = await useForestEdgeArt(page)` до первого перехода на игровую страницу. Он включает `estateArt`, `estateForest`, `estateShop` и `estateMoss`, устанавливает `estateFiles` и обслуживает проверенные PNG только на `127.0.0.1` по пути `/__estate__/`. Флаг магазина нужен для загрузки скамьи. Выбор героя, состояние участка и права на предметы задаёт игровая фикстура.

Без браузера `forestEdgeArt()` синхронно возвращает такой же `Map` из 12 имён с расширением и буферов. Оба вызова проверяют SHA-256 заново и работают независимо от `HOME_BASE_FOREST`.

| Состав | Источник проверки |
|---|---|
| Тхалла `C.png`, лист 1024×512, 8×4 полных кадра по 128×128 | [ART-Q, запись C](../.agent/tasks/art-q/evidence.json). B3 из DEV и закрытого пилота имеет ячейку 64×64 и сюда не подходит. |
| Трава C1 `d.png` | [SHA-256 файла C1](../.agent/tasks/grass-c1/evidence.json), поле `sourceAndResponseSha256` |
| Дом, фонарь, скамья | [ART-P](../.agent/tasks/art-p/raw/batch.json), [BASE-4](../.agent/tasks/art-p/raw/base-4.json), [BASE-7](../.agent/tasks/art-p/raw/base-7.json), для дома и фонаря также ART-Q |
| Мох | [BASE-12](../.agent/tasks/base-12/prep/candidate-evidence.manifest.json) |
| По две берёзы, ели и ивы | [Шесть оригиналов BASE-8B](../.agent/tasks/base-8b/trees.sha256) |

## Восстановление из готовой копии

Git содержит контрольные суммы. Сами 12 PNG нужны из рабочей копии с проверенной поляной. Из корня целевого репозитория с установленными зависимостями укажите абсолютный путь к ней и выполните в Bash. Команда сохраняет существующие файлы и в конце сверяет весь комплект с записями целевого репозитория.

```bash
(
  set -eu
  src=/absolute/path/to/working/mushroom-master
  art=.agent/home-field-workspace/candidates
  for file in "$art"/art-q-v1/latest/C.png "$art"/grass-c1/latest/d.png \
    "$art"/home-base/latest/{mushroom_house,mushroom_lantern,oyster_bench}.png \
    "$art"/base-12/latest/velvet_spore_mat.png \
    .agent/tasks/base-8-trees/originals/{birch,spruce,willow}_0{1,2}.png
  do
    mkdir -p "$(dirname "$file")"
    if [ ! -e "$file" ]; then cp -n "$src/$file" "$file"; fi
  done
  node --input-type=module <<'JS'
import { forestEdgeArt } from './tests/game/home-base-art.js';
import { bufferSha256 } from '@microwavedev/backpack-game-core/tooling/image';
for (const [name, bytes] of forestEdgeArt()) console.log(bufferSha256(bytes), name);
JS
)
```

Успех даёт 12 строк. При ошибке проверьте указанный путь и ожидаемый SHA-256. Переместите неверную копию в отдельный локальный архив, проверьте источник и повторите блок. Не переименовывайте B3 в C и не заменяйте отсутствующие деревья похожими. Держите PNG вне Git и `web/public`. Для деревьев проверьте локальное исключение `/.agent/tasks/base-8-trees/` в `.git/info/exclude`.

Для старых сценариев `verifiedArt(true, true, true)` по-прежнему возвращает 11 файлов без C1. В `useEstateArt` лес зависит от `HOME_BASE_FOREST=1`, а при отсутствии C1 выводится предупреждение и остаются тайлы. Проверка штатных тайлов сохранена и для строгого набора. Пробный запуск юнитов без локальных PNG выполняется командой `node --test tests/game/home-base-forest-edge-art.test.js`.
