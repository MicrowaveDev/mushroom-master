# AUTH-UI · Проверка Flow A

База 5df3bd44. Сравнение с scene.html при отключённой анимации в Chromium, 390×844 и 1440×900. Снимки и журналы остаются локально. Команда для повторной проверки и создания снимков из корня игры

```sh
PLAYWRIGHT_TEST_BACKEND_PORT=3521 PLAYWRIGHT_TEST_FRONTEND_PORT=4574 PLAYWRIGHT_SPEC='{auth-scenes,google-auth,home-field-entry,home-field-playable,session-recovery,coverage-gaps}.spec.js' npm run game:test:e2e
```

- AC1. auth-scenes проверяет А → В → А и смену языка. home-field-entry проверяет сохранение сцены и фокуса после отмены. coverage-gaps проверяет вход до знакомства с игрой при запрете localStorage. При запрете данные доступны до перезагрузки.
- AC2. auth-scenes измеряет обе крайние точки движения и возврат, видимость краёв картинки, неподвижность кнопок и отключение анимации. Снимки raw/{a,c}-{320,375,390,430,1280,1440}.png. При сравнении с макетом заголовок, кадрирование и расположение Telegram совпадают на телефоне и десктопе.
- AC3. raw/google-390.png и raw/google-390-open.png показывают порядок кнопок и раскрытие других способов. raw/dev-320.png и raw/expanded-320.png показывают режим без Google. В ../home-field-h12/raw/frames/ находятся code.png и retry.png. Проверены клавиатура, повторный вход после ошибки, возврат из кода и переход в игру.

Google Identity Services и Telegram подменены в тестах. Браузерный сценарий проверяет конфигурацию outline и реальную локальную сессию. Оформление внешнего iframe, нативный Telegram и вход с боевыми аккаунтами не проверялись.

Прогон Playwright прошёл 36/36 (raw/flow.log). Во время работы прошли 781/781 в `npm run game:test` (raw/unit.log). После изменений кнопок повторно прошли 13/13 в `node --test --test-concurrency=1 tests/game/{auth,google-auth,session-recovery}.test.js` (raw/auth-unit.log).
