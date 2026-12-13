# H7 · Проверка книги · #11

База Mushroom 67dd5433ca3bc64f6159af28e7df16364212e314 и ядро aab16716ba460b8f69289c69a2f8d2c77ebd6ad0. Ревизия определяется raw/reviewed.sha256. Проверялся локальный Chromium с изолированными данными. Для каждого PNG в той же папке есть одноимённый JSON. Повторять в отдельной копии по handoff.md.

## AC1 · PASS

Проверены PASS, хеши манифестов и все записи G7 и H1–H6 с историческими версиями изменённых файлов. Девять исходных кадров сняты до изменения кода.

- `bash .agent/tasks/home-field-h7/check.sh before`
- `python3 .agent/tasks/home-field-h7/proof.py`

[raw/input.log](raw/input.log), [raw/history.log](raw/history.log), [raw/before.log](raw/before.log), [raw/before/development-390-recipes.png](raw/before/development-390-recipes.png), [raw/before/development-1440-prep.png](raw/before/development-1440-prep.png)

## AC2 · PASS

В dev после входа /home?field=1, в closed-pilot /home и /prep без параметров. Обычная сборка, Classic, прямые /wiki и /recipes, отключение, forced и другой герой сохраняют прежние экраны. Пять сценариев fusion-ui.

- `bash .agent/tasks/home-field-h7/check.sh build`
- `bash .agent/tasks/home-field-h7/check.sh classic`

[raw/modes.log](raw/modes.log), [raw/classic.log](raw/classic.log), [raw/pilot/production-390-prep.png](raw/pilot/production-390-prep.png), [raw/pilot/closed-pilot-390-wiki.png](raw/pilot/closed-pilot-390-wiki.png), [raw/pilot/closed-pilot-1440-recipes.png](raw/pilot/closed-pilot-1440-recipes.png), [raw/pilot/closed-pilot-375-prep.png](raw/pilot/closed-pilot-375-prep.png)

## AC3 · PASS

Поиск по двум языкам, категория и пустая выдача. Сбой списка, задержка, пустой ответ, повтор статьи, закрытые разделы, переход к Кирту с возвратом к прежней позиции. Для длинной строки и отрицательных проверок перехвачены только локальные ответы.

- `bash .agent/tasks/home-field-h7/check.sh book`
- `bash .agent/tasks/home-field-h7/check.sh browser`

[raw/verified.log](raw/verified.log), [raw/browser.log](raw/browser.log), [raw/frames/390-ru-article.png](raw/frames/390-ru-article.png), [raw/frames/1440-en-article.png](raw/frames/1440-en-article.png), [raw/frames/375-long.png](raw/frames/375-long.png), [raw/frames/375-retry.png](raw/frames/375-retry.png)

## AC4 · PASS

Все 19 результатов доступны через фильтр. Поиск sporeblade находит Серп. Переход к составу и обратно, характеристики и локальные изображения, недоступная запись отключена. Проверены рюкзак, хранилище, магазин и отсутствие. Вложенная цепочка и кратность покрыты синтетическим примером ядра.

- `bash .agent/tasks/home-field-h7/check.sh book`
- `bash .agent/tasks/home-field-h7/check.sh browser`
- `cd vendor/backpack-game-core && npm test`

[raw/verified.log](raw/verified.log), [raw/core.log](raw/core.log), [raw/navigation/390-ru-recipes-detail.png](raw/navigation/390-ru-recipes-detail.png), [raw/navigation/1440-en-recipes.png](raw/navigation/1440-en-recipes.png), [raw/frames/375-missing.png](raw/frames/375-missing.png), [raw/frames/390-ru-prep.png](raw/frames/390-ru-prep.png)

## AC5 · PASS

Один GameDialog и остановленная сцена. Возврат через Escape, заголовок, историю и имитацию Telegram восстанавливает фокус. Измерены позиции последней строки рецептов и связанной статьи. В браузере также проверены десять возвратов H2.

- `bash .agent/tasks/home-field-h7/check.sh book`
- `bash .agent/tasks/home-field-h7/check.sh browser`

[raw/browser.log](raw/browser.log), [raw/verified.log](raw/verified.log), [raw/navigation/390-ru-wiki.png](raw/navigation/390-ru-wiki.png), [raw/navigation/1440-en-wiki-detail.png](raw/navigation/1440-en-wiki-detail.png)

## AC6 · PASS

Два сценария H7 H9 сравнили до и после весь ответ забега, предметы, пять предложений, HUD, выбор, доступность Ready и ноль API-запросов браузера за сворачивание, повторное открытие и выход. Проверка GET выполнялась отдельно тестовым клиентом.

- `bash .agent/tasks/home-field-h7/check.sh book`

[raw/verified.log](raw/verified.log), [raw/frames/390-ru-prep.png](raw/frames/390-ru-prep.png), [raw/frames/1440-en-prep.png](raw/frames/1440-en-prep.png)

## AC7 · PASS

RU/EN, 375×667, 390×844, 1280×800 и 1440×900. Проверены разделение страниц, касания, Tab, кольцо фокуса, reduced motion, изменение размера, отступы Telegram и попадание в кнопки. В 27 проверках геометрии нет замечаний. Контроль всех 139 пар PNG и JSON.

- `bash .agent/tasks/home-field-h7/check.sh book`
- `bash .agent/tasks/home-field-h7/check.sh build`
- `bash .agent/tasks/home-field-h7/check.sh browser`

[raw/proof.log](raw/proof.log), [raw/verified.log](raw/verified.log), [raw/frames/375-en-prep.png](raw/frames/375-en-prep.png), [raw/frames/1280-ru-article.png](raw/frames/1280-ru-article.png), [raw/frames/390-en-library.png](raw/frames/390-en-library.png), [raw/frames/1440-ru-prep.png](raw/frames/1440-ru-prep.png), [raw/pilot/closed-pilot-390-recipes.png](raw/pilot/closed-pilot-390-recipes.png)

## AC8 · PASS

531 тест ядра и 675 игровых, обе сборки и 56 браузерных сценариев. Сценарий включён через *.spec.js. В логах Vite остаются предупреждения о размере пакетов и общем импорте ArtifactGridBoard. Ограничения и повтор для H9 в handoff.md.

- `cd vendor/backpack-game-core && npm test`
- `cd vendor/backpack-game-core && npm pack --dry-run`
- `bash .agent/tasks/home-field-h7/check.sh unit`
- `bash .agent/tasks/home-field-h7/check.sh build`
- `bash .agent/tasks/home-field-h7/check.sh book`
- `bash .agent/tasks/home-field-h7/check.sh browser`
- `bash .agent/tasks/home-field-h7/check.sh classic`

[raw/core.log](raw/core.log), [raw/pack.log](raw/pack.log), [raw/unit.log](raw/unit.log), [raw/build.log](raw/build.log), [raw/pilot.log](raw/pilot.log), [raw/verified.log](raw/verified.log), [raw/browser.log](raw/browser.log), [raw/classic.log](raw/classic.log), [raw/proof.log](raw/proof.log)
