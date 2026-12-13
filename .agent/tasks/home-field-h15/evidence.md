# H15 · Проверка #11

База 147f1295c6d71c37601e13787118fe4c65cb9f05, текущие байты в raw/reviewed.sha256. Из корня Mushroom на APFS в отдельной копии согласно handoff.md запустить по очереди для всех PNG и JSON

```bash
f=.agent/tasks/home-field-h15
env -i PATH="$PATH" HOME="$HOME" bash "$f/check.sh" before
env -i PATH="$PATH" HOME="$HOME" bash "$f/check.sh" after
python3 "$f/verify.py"
```

## Визуальная проверка

- AC1 PASS. В audit.html и ../home-field-h13-recheck/raw/gallery/375/recipes.png названия зажаты между картинками. Базовые raw/before/375-ru-recipes.png и raw/before/348-ru-zoom.png воспроизводят узкую строку. В raw/before.log на 348 px подсказка занимает 153 px при запасе 131 px, включая резерв под очистку. В raw/before/348-ru-long.png значки на разных уровнях. verify.py сверяет входные вердикты, хеши манифестов и исторические исходники H14.
- AC2 PASS. По 88 кадров в raw/before и raw/after с одноимёнными JSON. В raw/after/375-ru-recipes.png и raw/after/1440-en-recipes.png полное имя над парой 44×44, результат слева 64×64. Дополнительных рамок и плашек нет. В raw/after/348-ru-zoom.png и raw/after/348-ru-long.png обе иконки на 118 px. Поле поиска при 125% вмещает 197 px из 252. См. raw/after/348-ru-stress.png и raw/after/348-ru-stressDetail.png для имени без пробелов. В raw/after.log метрики кнопок, перекрытия и ширина всех опций, в tests/game/home-field-book.spec.js проверка геометрии текста и компонентов всех рецептов.
- AC3 PASS. CDP в read.mjs и raw/after.log подтверждает Alegreya 700 в заголовках, Nunito 500 в описании и 700 в строках. raw/fonts.sha256, raw/after.sha256 и raw/ordinary.sha256 подтверждают изоляцию четырёх WOFF2 и двух лицензий. В raw/ordinary-fonts.log только Source Serif. Проверены /home без флагов, обычная версия, принудительный откат, отключение, Кирт, /wiki и /recipes.

## Поведение

- AC4 PASS. raw/after/390-ru-recipe.png, raw/after/390-ru-ingredient.png, raw/frames/375-missing.png и raw/dev/keyboard.png. read.mjs проверяет touch, пустую выдачу, фильтр, поиск sporeblade, переходы, фокус после Telegram Back, Escape и browser Back. dev.mjs проверяет Tab, F, Enter, Escape после входа на /home?field=1. raw/browser.log включает отказ статьи, повторную загрузку, блокировки, отсутствующий компонент, скролл, reduced motion и возврат к поиску. H14 в raw/after/375-ru-library.png сохраняет «Персонажи · 6». Старое ожидание другого шрифта на второй вкладке относится к H14.
- AC5 PASS. raw/frames/390-ru-prep.png, raw/frames/1440-en-prep.png и raw/browser.log. Подготовка сохранена, счётчики ×1, возврат без повторных запросов мутации. npm run game:start, npm run game:build -- --mode closed-pilot, npm run game:build, npm run game:test и PLAYWRIGHT_SPEC='home-field-{book,navigation,windows}.spec.js' npm run game:test:e2e. Прошли 678 модульных и 14 браузерных проверок. Логи dev, after-pilot, build, unit, browser в raw. Vite предупреждает о размере чанков.
- AC6 PASS на стороне автора. check.sh создаёт и удаляет одноразовые копии. В raw/.gitignore оставлен манифест. Проверка verify.py, manifest.py и shasum описана в handoff.md. Независимое заключение в verdict.json вне манифеста.
