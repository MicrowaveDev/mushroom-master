# H3-icons · 99575eda7aef3121a8cd1e830465e500e8a2c920

Только графика. Без сервера, SQLite, сборок, юнитов и игровых e2e. Интеграция в H3a.

**AC1 PASS** · raw/history.log, raw/before.sha256, ../home-field-h3/verdict.json

H3 PASS. 252/258 совпали напрямую. Для docs/user-flows.md, tests/game/home-field-{navigation,windows}.spec.js, web/src/home-field/{FieldWindow.js,HomeField.js,field.css} проверены исходные байты через git show 99575eda:<путь>. H2/H1/G7 проверены через python3 .agent/tasks/home-field-h3/proof.py --inputs. Код поля, SVG и артефакты сверены до и после экспорта.

**AC2 PASS** · prompts.json, .agent/artifact-image-workspace/raw/h3-icons/*.png

Пять отдельных вызовов встроенного image_gen с четырьмя просмотренными PNG на каждый. Прямая прозрачность вместо цветового ключа. Пути запросов приведены относительно Mushroom.

**AC3 PASS** · raw/390.png, raw/1440.png

Крупное золотое перо отделяет дневник от открытой книги с красной закладкой. Пара с разными шляпками читается как группа. У шестерни восемь зубцов и зелёный центр. У домика видны дверь и светящееся окно. Толстый тёплый контур, светлые грани и тени соответствуют образцам.

**AC4 PASS** · check.sh, raw/check.log

150×150 RGBA, среднее по площади с учётом альфы, заполнение при alpha ≥128 от 41,44 до 56,36%, минимум 9 px поля. Скрипт заново сравнивает все пиксели с обработанным оригиналом и отвергает непрозрачный угловой пиксель в памяти.

**AC5 PASS** · raw/{375,390,1440}.{json,png}

Проверены sidecar и снимки Chromium 1×. Черновик H3a, новая серия, образцы, 44 px, пары 22/24/26, светлый фон. Без видимых ореолов, обрезки, пересечений, пропавших файлов и выхода за экран. На 22 px мелкие элементы окна сливаются, дверь и крыша различимы.

**AC6 PASS** · spec.md, handoff.md, raw/reviewed.sha256

Манифест охватывает результаты, исходники, референсы и проверки. Независимое решение сохраняется отдельно в verdict.json.

Проверка, повтор снимков в отдельном каталоге и сверка оригиналов

```sh
bash .agent/tasks/home-field-h3-icons/check.sh
bash .agent/tasks/home-field-h3-icons/check.sh "$(mktemp -d)"
shasum -a 256 -c .agent/tasks/home-field-h3-icons/raw/reviewed.sha256
```
