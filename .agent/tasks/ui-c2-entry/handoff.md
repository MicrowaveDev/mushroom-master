# UI-C2-entry · #11

This follows UI-C2-HUD 1ec4be5. The new user request replaces its menu notification route. Use this stage for the current routes. The workshop keeps its independent notification entry. H18.0 surfaces must precede field-hud.css. The shop has a read-only preview, with no purchase, claim or equip action.

A1 should reuse web/src/home-field/woodland/frames/{C,A,B}.png. The three original files match docs/frame-shop-plan.md. No new generation. A4 should replace the preview in FieldPage with the shared catalog, preserving the Shop entry and history origin. Avoid a second catalog. Keep the notification title even when it isn't a menu item, because community tabs share the title mapping. C2 should recheck safe areas in Telegram after C1.

Reproduce in a fresh disposable copy of Mushroom named /tmp/c2hud.XXXXXXXX with dependencies and populated core, without .env. Move the copy's raw/reviewed.sha256 aside first. From that copy run each command with a fresh SQLite file.

    env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/ui-c2-entry/check.sh visual
    env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/ui-c2-entry/check.sh unit
    env -i PATH="$PATH" HOME="$HOME" bash .agent/tasks/ui-c2-entry/check.sh browser

Review JSON before PNG. Compare raw/after/348-ru-{closed,open}.png to the same filenames under ../ui-c2-hud/raw/after. Large mode simulates 125% root font size with Telegram insets and displayed stress data via the DOM. Currency names stay available to screen readers when icons are shown instead. Browser checks use local fixtures, with no real Telegram hardware, network purchases or production deployment.

## Follow-up critique of the left edge

hud_left reviewed the clipped 348px capture and the initial revision with full labels. We compared a single silhouette and separate buttons with stacked currency icons. A single dark surface with a divider retains separate buttons and aligns both amounts. The regular 348px layout has a 34px portrait and room for the full level label. At 125% the face is hidden on narrow devices. The right-hand controls retain 46px targets. The extra row alternative consumed portal space.

After feedback about the right edge we centered the icon and amount columns together, kept tabular figures and added assertions for wrapping and at least 16px clearance. At 348px, zero has 37px clearance and both long values have 18px at 125%. Unit results cover the same code before this final CSS spacing change. Both builds, screenshots and browser tests rerun after spacing changes.
