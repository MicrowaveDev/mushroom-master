# A2 · #11 · Camera and event interfaces

Base ef1cee91639c2309477828c1ac464e860e435e53 plus [reviewed files](raw/reviewed.sha256). A1 PASS and 13 hashes checked before changes. The lifecycle spec now writes into A2 to preserve A1 captures.

## Reproduce

Run `npm run game:start`, sign in locally at http://127.0.0.1:4174 and visit `/home?field=1`. Append `&fieldDebug=1` for outlines. Browser proof used isolated Playwright sessions with a selected character. The final two commands regenerate the lifecycle PNGs and the laptop debug PNG respectively, including JSON sidecars.

```sh
npm run game:test
npm run game:build
npm run game:home-field:validate -- --production
PLAYWRIGHT_SPEC=home-field-lifecycle.spec.js npm run game:test:e2e
PLAYWRIGHT_SPEC=home-field-camera.spec.js npm run game:test:e2e
```

[Command output](raw/checks.txt) · [Checks per criterion](evidence.json)

- AC1 · Both gates and the red development marker fit the world safe frame and visible stage at all three requested sizes. Approved registry entries only. Sidecars and images inspected. Only peripheral foliage and props crop.
- AC2 · Historical portrait zoom puts gate centers at −104.62 and 494.62 CSS pixels. Projected gate rectangles, labels, hit testing and separation pass after rotation and with simulated insets. Debug bounds use the same Phaser sprites.
- AC3 · 21 samples across seven layouts at both gates and spawn. Maximum world error below 0.000028 against Phaser and client inversion. Fixed the odd-size camera matrix rounding found at 844 × 390.
- AC4 · Camera Math defines signals and ownership. Live RU to EN update retains canvas. Readiness, late import, visibility, resize and three teardowns per renderer and viewport pass.
- AC5 · 666 unit tests, production build, 12 approved environment assets, six lifecycle and two camera tests passed. Build retains chunk warnings. Independent decision recorded separately in verdict.json.

## Visual review

[debug-laptop.json](raw/screenshots/debug-laptop.json) · [debug-laptop.png](raw/screenshots/debug-laptop.png) · [lifecycle-desktop.json](raw/screenshots/lifecycle-desktop.json) · [lifecycle-desktop.png](raw/screenshots/lifecycle-desktop.png) · [lifecycle-mobile.json](raw/screenshots/lifecycle-mobile.json) · [lifecycle-mobile.png](raw/screenshots/lifecycle-mobile.png)

The original fractional CSS height clipped the canvas by less than one CSS pixel. Rounding the host size restored full viewport intersection. Static lighting covers the portal mattes. Journey is fenced on the left, Arena glows on the right. The classic return remains clear.

## Handoff

B owns movement, blockers and triggers. D owns functional controls and should reserve HUD space outside the measured host. C needs separate art approval. The red cap is a temporary marker. No movement, service actions, pilot switch, full release suite or real-device verification in this stage. Coordinator owns the ledger and shared flow references, including the new screenshot destination.
