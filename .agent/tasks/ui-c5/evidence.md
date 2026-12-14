# UI-C5 · проверка на 6196c09 + изменения из raw/reviewed.sha256

Core ffd5d2f. Все пути ниже относительно .agent/tasks/ui-c5, команды из корня игры. Для каждого PNG рядом одноимённый JSON. Полная последовательность в handoff.md, промежуточные сбои в problems.md.

## AC1 · PASS

Общие оси имён и значений, многострочный состав и рейтинг, собственное место и отдельная строка. Длинные данные тестовые.

[raw/after/348x620-ru-large-rank.png](raw/after/348x620-ru-large-rank.png) · [raw/browser/1440-en-friend.png](raw/browser/1440-en-friend.png) · [raw/browser/390-ru-current.png](raw/browser/390-ru-current.png) · [raw/after.log](raw/after.log)

    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh after
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh browser

## AC2 · PASS

Один диалог, пауза, возврат через Telegram, браузер, Escape и крестик. Колокольчик, нижняя панель В, Tab и touch. Для 120 состояний проверены 46 px, попадания и отсутствие пересечения после прокрутки к цели.

[raw/after/390x844-en-large-bell.png](raw/after/390x844-en-large-bell.png) · [raw/after/348x620-ru-dock.png](raw/after/348x620-ru-dock.png) · [raw/after/348x620-ru-large-settings.png](raw/after/348x620-ru-large-settings.png) · [raw/after.log](raw/after.log) · [raw/browser.log](raw/browser.log)

    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh after
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh browser

## AC3 · PASS

Загрузка, пустые списки, отказ чтения, повтор c фокусом, задержка и отказ записи, сохранение через API и reload. Данные состава, истории и входящего вызова подставлены без отправки.

[raw/browser/348-ru-empty.png](raw/browser/348-ru-empty.png) · [raw/browser/348-en-loading.png](raw/browser/348-en-loading.png) · [raw/browser/390-ru-retry.png](raw/browser/390-ru-retry.png) · [raw/browser/348-en-feed.png](raw/browser/348-en-feed.png) · [raw/browser/348-ru-failure.png](raw/browser/348-ru-failure.png) · [raw/browser/390-ru-saved.png](raw/browser/390-ru-saved.png) · [raw/browser/1440-en-restored.png](raw/browser/1440-en-restored.png) · [raw/browser/390-ru-incoming.png](raw/browser/390-ru-incoming.png) · [raw/browser.log](raw/browser.log)

    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh browser

## AC4 · PASS

Две локали, шесть размеров и два масштаба, эмуляция insets и reduced motion. 122 до, 122 после на closed-pilot без query, 60 в E2E на home-field-test без query. Проверены размеры, scrollY, overflowX, изображения и rawStatusTokens.

[raw/before/375x667-ru-rank.png](raw/before/375x667-ru-rank.png) · [raw/after/375x667-ru-rank.png](raw/after/375x667-ru-rank.png) · [raw/after/1440x900-en-settings.png](raw/after/1440x900-en-settings.png) · [raw/gallery.html](raw/gallery.html) · [raw/freshness.json](raw/freshness.json)

    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh baseline
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh before
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh builds
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh after
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh browser
    python3 .agent/tasks/ui-c5/verify.py --gallery

## AC5 · PASS

game:test 684/684, обе сборки, изоляция CSS, Classic и откат 8/8, штатный game:test:e2e с PLAYWRIGHT_SPEC=home-field-community-pilot.spec.js 6/6 без повторов в финальной серии.

[raw/unit.log](raw/unit.log) · [raw/ordinary.log](raw/ordinary.log) · [raw/pilot.log](raw/pilot.log) · [raw/catalog.log](raw/catalog.log) · [raw/classic.log](raw/classic.log) · [raw/browser.log](raw/browser.log)

    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh builds
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh after
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh unit
    env -i HOME="$HOME" PATH="$PATH" bash .agent/tasks/ui-c5/run.sh browser
