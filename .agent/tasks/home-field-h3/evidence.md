# H3 · навигация поляны · #11

Локальная проверка поверх d05646558d740979eb8eb7bb16543accd545790e и core 881407d696937b592c7bb3941a9a6364e421c76e. Точная ревизия задаётся raw/reviewed.sha256. Содержимое до проверки и ошибки промежуточных прогонов описаны в problems.md. Результат независимого ревью хранится отдельно в verdict.json.

Все команды ниже выполняются из mushroom-master через `bash .agent/tasks/home-field-h3/check.sh <аргумент>`. Для снимков каждого набора открыть одноимённый JSON перед PNG. Запускать для воспроизведения в копии по handoff.md.

| AC | Статус | Проверка и доказательства |
|---|---|---|
| AC1 | PASS | before на d056465, 8 тестов, raw/before.log и raw/before/menu-{mobile,desktop}.png. Сравнить с raw/navigation/{390,1440}-ru-menu.png. APFS без .env и отдельная SQLite. raw/input.log, raw/history.log и python3 .agent/tasks/home-field-h3/proof.py проверяют H2 124, H1 233 и G7 213 файлов. Заменённые исходники сверены с Git, включая core |
| AC2 | PASS | navigation, raw/navigation/{390,1440}-{ru,en}-{squad,wallet}.png. Шесть героев CharactersScreen, два баланса и наборы WalletPanel. В одном окне с полем. Тест windows проверяет также прежний кошелёк в Classic с подменой оплаты |
| AC3 | PASS | navigation, raw/navigation/390-ru-{profile,friends,leaderboard,notifications,wiki,recipes,settings}.png и соответствующие 1440-en. Журнал, код друга, строка рейтинга, пустая лента, библиотека и каталог с деталями, сохранение настроек. Вложенные переходы в raw/navigation/390-ru-{wiki,recipes}-detail.png. Повтор после отказа сети для рейтинга, статьи и кошелька. Classic → поле → продолжение |
| AC4 | PASS | navigation, raw/navigation.log, тест сравнивает полный GET забега после каждого пути, тот же Phaser, неподвижную позицию, отсутствие цели и мутаций забега, возврат фокуса. В Classic сцена снята. windows, raw/windows.log и raw/windows/freeze-{1,2}.png. Первое фото во время входа окна, второе через 350 мс. Нижняя часть героя закрыта листом, координаты и шаги дополнительно проверены в десяти циклах |
| AC5 | PASS | navigation, raw/navigation/{390,1440}-{ru,en}-menu.png и обе локали для каждого раздела. POST настроек, заголовки и продолжение без перезапуска. field, raw/field.log, смена языка после шага, проверка HUD, статистики, Путешествия |
| AC6 | PASS | navigation, 60 пар PNG/JSON, включая raw/navigation/375-ru-{menu,wallet,recipes-detail,settings}.png. Сравнить с raw/navigation/390-ru-settings.png. На низком экране нижние действия доступны прокруткой. Проверены видимые центры элементов, границы окна, отсутствие горизонтальной прокрутки, поворот, reduced motion и insets. windows, ещё 22 пары и Tab в обе стороны |
| AC7 | PASS | core, raw/core.log и raw/pack.log. unit, raw/unit.log. build, raw/build.log, raw/pilot.log, raw/modes.log, raw/modes/pilot.png. Dev и closed-pilot проверяют все входы, ordinary остаётся в Classic. Сборщик предупреждает о размере чанков и статическом импорте ArtifactGridBoard. Playwright автоматически включает *.spec.js. Прогоны navigation, windows и field, соответствующие логи в raw. Сюда входят прямые страницы, fallback и recovery |
| AC8 | PASS | docs/user-flows.md, spec.md, handoff.md, proof.py, raw/reviewed.sha256. Самопроверка перед независимым решением в verdict.json |

Результаты относятся только к Chromium с тестовыми аккаунтами и эмуляцией Telegram BackButton. Платежей, отправки приглашений, публикации, изменения сервера и запуска следующих этапов не было.

## Повтор после CHANGES

AC3 и AC6. Первая проверка выявила вторую кнопку Wiki внутри статьи. Архив замечания в raw/review1/verdict.json. После объявления embedded как Boolean повторены navigation, build с modes и unit. В raw/navigation/390-en-wiki-detail.png и raw/navigation/1440-ru-wiki-detail.png только стрелка заголовка. На самостоятельном /wiki кнопка работает во всех трёх режимах, см. raw/modes.log. Код ядра, поведение поля вне статьи и предыдущие результаты windows и field не менялись.
