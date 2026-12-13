# H13 · #11 · локальный пилот

**CHANGES.** Сначала [воспроизведение и владельцы](problems.md). Блокирует повторная загрузка с действующей сессией после единичной ошибки bootstrap. Также передать H6 наблюдение о двух диалогах. Перед повторной приёмкой нужны исправленный билд, новая проверка обоих путей и независимое ревью его точных байтов. На этой итерации изменены только доказательства H13 и две разрешённые E2E. Никаких изменений core, runtime, правил или маршрутов. docs/user-flows.md остаётся актуальным. Журнал, коммиты и публикация у координатора.

## Посмотреть

[Галерея](gallery.html) работает локально с соседним raw. Пять разделов, фильтры ширины, оригинал PNG и ссылка JSON на каждом кадре. Начинать с JSON, где указаны маршрут без флагов, размер, SHA-256, число стартов и canvas. В [375](raw/gallery/375/), [390](raw/gallery/390/) и [1440](raw/gallery/1440/) по 38 пар. На каждом размере открыть pick- и squad- для lomie, axilin, kirt, morga, dalamar, thalla. Проверить geometry, основное действие и все лица. После recap и home смотреть record, playback, again, returned, classic. Сравнить [движение](raw/screenshots/) walk0–5 на desktop и mobile, пересечения в depth-*, [стекло H3a](raw/glass/) и [отказ восстановления](raw/reconnect/). Дополнительные RU/EN, отступы и повороты в raw/final/tasks/home-field-h*/raw/. Имена предыдущих этапов внутри final относятся к новому прогону.

## Сверить локальную выдачу

Mushroom 6e1b2e862bd6dc585f6a3035c4442d18a3b945e1, core 7b832090a98b0f5f401b92b90a02312eef62e869. Пути от mushroom-master. Дайджесты SHA-256 списков файлов ниже.

| Список | Файлов | SHA-256 |
|---|---:|---|
| [Закрытая сборка](raw/build.sha256) | 700 | bd4290ccdf6d56686912131a87da192d828d597df4adc1ae8464cc85932b0bb9 |
| [Обычная](raw/ordinary.sha256) | 695 | fdc405f7ec7436e15cca825d5bcf2d35d5cd979874fea2f3a21bc1d888e93bc8 |
| [Проверка HTTP относительно dist](pilot.sha256) | 234 | 708af5eb5050d33f6c204094740b1b15a8839fb8e5832ae53a61b8364cde0c47 |

На своей локальной раздаче статического dist выполнить `node .agent/tasks/home-field-h13/verify-local.mjs http://127.0.0.1:PORT`, заменив PORT на порт проверяемой копии. Только loopback, без пути, редиректов и авторизации. Без аргумента запускает одноразовый сервер из tmp/closed-pilot/dist. Проверена только собственная копия, см. raw/served.log. 4395/3395 не использовались. Проверка сверяет байты, включая index.html (96548b3f…), assets/mountField-uBbBqtPU.js (6205dcc7…), home-field/atlases/main.json (bc3b3cc6…) и B3 (4a55ad50…). Отдельно проверить /home без query, home_field_v1, 6472ee60. Полный список проверять из корня сборочной копии командой shasum -a 256 -c с абсолютным путём к raw/build.sha256. HTTP-проверка не выявляет лишние файлы и не идентифицирует backend. В обеих локальных сборках из web/public также скопированы .DS_Store и 465 игнорируемых JPG gacha-plan/e2e_gacha_season, как и в локальном G7. Они исключены только из HTTP-списка. Перед распространением собрать чистый пакет и пересверить состав и хеши.

## Повторить проверку отдельно

Только macOS APFS, установленные зависимости и Puppeteer Chromium, локальные доказательства G7–H12 и grass-family/latest. Использовать отдельный каталог той же ревизии с исправленными E2E и скриптами H13, свежим raw H13, без .env. Не перезаписывать текущий пакет. Все команды из корня Mushroom. Запускать через env -i с PATH и HOME. Рабочие данные и SQLite в одноразовых копиях, только локальные пользователи и заглушки.

```bash
f=.agent/tasks/home-field-h13
r=$f/raw
mkdir -p "$r"
isolated_h13() { env -i PATH="$PATH" HOME="$HOME" bash "$f/$1" "${@:2}"; }
python3 "$f/inputs.py"
isolated_h13 run.sh build
w=$(cat "$r/build.root")
isolated_h13 baseline.sh
cp "$w/$r/g7.sha256" "$r/"
cp "$f"/{verify-local.mjs,pilot.sha256} "$w/$f/"
(cd "$w" && node "$f/verify-local.mjs") >"$r/served.log"
isolated_h13 glass.sh
isolated_h13 measure.sh dev pilot network long probe depth disposal journey
isolated_h13 measure.sh reconnect interrupt interrupt-https interrupt-g7 challenge tutorial pending unfinished reselect decode
isolated_h13 final.sh
isolated_h13 recheck.sh
isolated_h13 optins.sh
isolated_h13 community.sh
isolated_h13 measure.sh paired
cp -cR "$w/$r/" "$r/"
node "$f/gallery-check.mjs"
python3 "$f/scan.py" final optins
python3 "$f/performance.py"
```

Для второго набора замеров параллельно с полным E2E выполнить в другом терминале с теми же переменными `isolated_h13 measure.sh paired`, сразу перенести "$w/$r/paired.json" в "$r/paired-loaded.json" и "$r/paired.log" в "$r/paired-loaded.log". После остановки браузерных тестов выполнить одиночный paired как указано выше. При сбое final.sh сохранить вывод и продолжить независимые проверки. Проверив путь w по build.root и наличие своего raw/build.sha256 внутри него, удалить только эту временную копию. final.sh, optins.sh, community.sh и recheck.sh убирают собственные копии сами. Прототип использует npm run game:start с изолированным входом и /home?field=1. Встроенные проверки из G7 адаптированы в measure.sh к одному bootstrap после выхода, статике H12 и текущим селекторам.

Исторические run.sh full, diagnostic, repeat и targeted.sh фиксируют состояние до применения патчей, их результаты сохранены отдельно. Не накладывать эти патчи повторно. Для ревью имеющегося пакета из mushroom-master выполнить `python3 .agent/tasks/home-field-h13/proof.py`, `python3 .agent/tasks/home-field-h13/performance.py`, `shasum -a 256 -c .agent/tasks/home-field-h13/raw/reviewed.sha256`. Проверка proof.py сверяет и зарегистрированные отказы. Её успешный выход не означает приёмку продукта. verdict.json записывается после независимой проверки вне списка. Объёмные доказательства остаются локально.

## До расширения

На согласованном закрытом HTTPS отдельно заполнить [форму устройства](../home-field-f-recheck/device-form.md) для Telegram iOS и Android с точным билдом, моделью, ОС, WebView, безопасными отступами, Back, фоном, обоими поворотами, 20 сменами размера, холодной и тёплой загрузкой, десятью возвратами, памятью процесса, слушателями и текстурами после Classic. Измерить 30 секунд движения, цели 60 FPS на эталонном и 30 на слабом устройстве. Проверить восстановление после обрыва, обучение, второй забег и историю. Не сохранять ключи и initData. Отдельно нужны реальные провайдеры и авторизация, [пять самостоятельных новичков](../home-field-g6/novices.md), решение 15-D при исчерпании дневного лимита, #12 и человеческое согласование. Граница B3 Thalla сохранена. Ни разрешения на расширение пилота, ни проверки на физических устройствах этот отчёт не даёт.
