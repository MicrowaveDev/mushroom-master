# A4 + C4 · локальная проверка

[Галерея](raw/gallery.html) содержит 348 пар PNG/JSON, из них 22 до и 76 после на настоящей закрытой сборке, остальные из зарегистрированных сценариев. JSON содержит viewport, заголовки, ошибки рисунков и overflow. Дополнительные измерения в [checks.json](raw/after/checks.json). Сверены входы из меню и кошелька, сравнительные кадры, портреты всех шести бойцов и состояния тестового заказа.

| Критерий | Результат и доказательство |
|---|---|
| AC1 | PASS. [Витрина](raw/wallet/348-ru-skins.png), [Тхалла](raw/wallet/1440-en-catalog-thalla.png), [облик](raw/wallet/equipped.png), [отряд](raw/squad/390-skins.png). 2 колонки, выравнивание цены, баланс, покупка и наборы в browser.log. |
| AC2 | PASS. [C](raw/after/en-390-125-C.png), [A](raw/after/ru-1440-125-A.png), [B](raw/after/ru-348-125-B.png), [ошибка B](raw/after/ru-missing.png). Ноль POST к assets и game-run в обеих локалях примерки. Проверены фокус, Escape, Back и снятие окна при смене сессии из другой вкладки. |
| AC3 | PASS. [Пополнение](raw/after/ru-topup.png), [заказ](raw/after/ru-confirm.png), [409](raw/after/ru-stale.png), [проверка](raw/after/ru-reconcile.png), [владение](raw/after/ru-owned.png). В каждой локали после пополнения 50, цена 12 → 15, первый запрос по новой цене не дошёл, ответ второго потерян, один ключ повтора. Одна выдача и одно списание, баланс 35. Проверки сервера в window-frames.test.js, профильные журналы в unit.log и after.log. |
| AC4 | PASS. [Отказ](raw/after/en-refused.png), [выбор](raw/after/en-applied.png), [итог](raw/after/en-recap.png). После покупки остаётся C. Отказ применения не меняет выбор. Повтор устанавливает A. Проверены смена героя и сессии, другой игрок и возврат к C с сохранённой A. [Смена сессии с незавершённым POST](raw/session-after.log) проверена без перезагрузки. |
| AC5 | PASS. [До](raw/before/ru-390-125.png), [после](raw/after/ru-390-125-A.png), [длинная строка](raw/after/en-long.png), [загрузка](raw/after/en-loading.png), [ошибка](raw/after/en-error.png), [пусто](raw/after/en-empty.png). 60 измерений, шесть целей на состояние, размеры от 44 px, попадания и отсутствие пересечений, движение отключено. 125% через корневой размер шрифта, длинная подпись подставлена в DOM. |
| AC6 | PASS. 685/685 game:test, обе сборки и проверка field-catalog/check-build.mjs, 8/8 Classic и откат, 45/45 E2E и 4/4 повторно после поправки reduced motion и ещё раз после исправления блокировки при смене аккаунта. 45/45 сняты до этих двух правок. Первые сбои в [диагностике](problems.md). Проверка независимым рецензентом оформляется отдельно. |

## Повтор в отдельной копии

Из корня без .env, с зависимостями и свободными портами 4614/4714/4814. Использовать свежий каталог raw с .gitignore, не перезаписывать проверенные файлы. Сначала на базе 6196c09 взять только скрипты задачи и выполнить before. После переноса изменений выполнить остальные шаги. Для нового манифеста сохранить исторический browser-first.log отдельно от текущих результатов.

```sh
f=.agent/tasks/home-field-h18-4
bash "$f/run.sh" before
# После переноса
bash "$f/run.sh" builds
bash "$f/run.sh" after
bash "$f/run.sh" unit
bash "$f/run.sh" browser
bash "$f/run.sh" focus
python3 "$f/verify.py" --seal
```

before/after создают кадры одноимённых каталогов через live.mjs. after также запускает classic.mjs. Статические файлы closed-pilot с локальным Express, отдельной SQLite и включённым серверным пилотом, без параметров URL. Вторая часть after передаёт серверу тестовый каталог только при NODE_ENV=test. Для прерывания сети и проверки ошибок применён Playwright. Покупки рамок не разрешены в обычном пилоте. browser генерирует wallet, navigation, squad, rewards через game:test:e2e в home-field-test с включением поля в bootstrap. focus повторяет три сценария H3 и один кошелька, перезаписывает navigation. Исключено создание приглашения в challenge. Telegram эмулирован. Полная матрица итогов A3 и полный H24 здесь не повторялись.

После CHANGES проверка node --test tests/game/home-field-wallet.test.js входит также в unit. Исторический session-before.log сохраняет воспроизведение до исправления.
