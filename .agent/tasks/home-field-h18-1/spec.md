# A1 · H18.1 · #11

## Source of truth

> можем сделать магазин ассетов чтобы пользователь мог выбирать обрамления? и сделать по умолчанию то что с грибами
>
> Только A1 = H18.1 после H18.0 и UI-C2-entry fc4838e. ... Не меняй оригиналы, не генерируй новые рисунки.

Scope per docs/ui-and-frame-sessions.md and docs/frame-shop-plan.md. Local clone main 5cd65af, core 7b83209, ports 4611/4711/4811. Only new home-field modules, tests/game/*frame*, this folder and the two documents below. No changes to live routes, shared modules/styles, shop preview, field, other windows, core, plans, data rules or audience. No purchases, grants, payment, invitations, publication or subsequent stages. Coordinator transfers reviewed files.

- AC1 Зафиксировать допущения в docs/game-requirements.md и docs/user-flows.md, сверить SHA оригиналов в trim-study с существующими web/src/home-field/woodland/frames/{C,A,B}.png, переиспользовать без дублей.
- AC2 Изолированный компонент рамки и примерка в локальном макете настоящих итогов, C по умолчанию, A/B только примерка, без выдачи, платежей, боёв, API и изменения живых маршрутов. Local fixtures only. A/B prices and availability undecided. Cancel restores default and focus.
- AC3 Кант привязан к панели, декор не закрывает героев, текст, кнопки, никаких висящих по экрану грибов и фонаря, сохранить личный фонарь Тхаллы и лес. Test C/A/B × win/loss/neutral × collapsed/details/awards where present. Check image loading, failure to C then plain, empty, retry, resize, touch, keyboard/focus, Escape/browser/Telegram Back, simulated insets, reduced motion, long copy and 125% in RU/EN at 348×620, 375×667, 390×844, 1280×900, 1440×900. Assert geometry and hit targets.
- AC4 Fresh before/after PNG and JSON, gallery, game:test, both builds, registered relevant E2E, query-free pilot, Classic/rollback. Root-relative raw/reviewed.sha256, evidence.md/json, handoff A2–A4, independent read-only verdict.json. Track and recheck any CHANGES until PASS. Physical Telegram and commercial flows excluded.
