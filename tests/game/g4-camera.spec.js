import { test, expect } from '@playwright/test';
import { open } from './home-base-fixture.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.skip(process.env.HOME_FIELD_G2 !== 'true' || process.env.HOME_FIELD_ENABLED !== 'true' ||
  process.env.HOME_BASE_PILOT !== '0', 'Short Roots clearing');

for (const [width, height] of [[390, 844], [1440, 900]]) test.describe(width + '×' + height, () => {
  const mobile = width === 390;
  test.use({ hasTouch: mobile, viewport: { width, height } });

  test('[Req 15-Y1] [Req 15-Y/B2/G/H/I] overview, mushroom, west portal, water, arena and return', async ({ page, request }) => {
    await page.addInitScript(() => { localStorage.mushroomPreferredLang = 'ru'; });
    const { stage } = await open(page, request, false);
    const id = name => page.getByTestId(name);
    const activate = locator => mobile ? locator.tap() : locator.click();
    async function frame(name) {
      await assertImagesLoaded(page);
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, '', 'g4-' + width + '-' + name + '.png', { description: 'G4 ' + name });
    }
    const state = () => stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      const { view, walk, children } = scene;
      const bounds = id => view.bounds(children.getByName(id).getBounds());
      return { arriving: !!scene.arriving, zoom: scene.cameras.main.zoom, x: walk.foot.x, y: walk.foot.y,
        arena: bounds('arena'), journey: bounds('journey'), spawn: view.project(el.fieldGame.fieldAssets.map.spawn),
        hero: bounds('player').height * el.fieldGame.fieldAssets.sheet.visibleHeight / 64 };
    });
    await expect.poll(async () => (await state()).arriving).toBe(true);
    const wide = await state();
    expect(wide.journey.x).toBeGreaterThan(0);
    expect(wide.arena.x + wide.arena.width).toBeLessThan(width);
    await expect(page.locator('.wake-guide')).toHaveCount(0);
    await frame('overview');
    await expect.poll(async () => (await state()).arriving).toBe(false);
    const play = await state();
    expect(play.zoom).toBeCloseTo(662 / 814, 6);
    expect(play.hero).toBeCloseTo(62.4);
    for (const [gate, x, y, w, h] of [
      [play.arena, 847.35774, 83.18312, 327.32403, 268.40570],
      [play.journey, 271.86471, 88.91129, 314.23107, 256.94936]
    ]) {
      expect(gate.x).toBeCloseTo(x - (mobile ? 622 : 0));
      expect(gate.y).toBeCloseTo(y + (mobile ? 62 : 0));
      expect(gate.width).toBeCloseTo(w);
      expect(gate.height).toBeCloseTo(h);
    }
    expect(play.spawn.x).toBeCloseTo(mobile ? 98 : 720);
    expect(play.spawn.y).toBeCloseTo(mobile ? 590.16 : 528.16);
    const cap = id('wake-mushroom');
    expect((await cap.boundingBox()).width).toBe(56);
    expect((await cap.locator('svg:first-child').boundingBox()).height).toBe(56);
    await expect(cap.locator('.wake-title')).toHaveText('Разбуди гриб');
    await expect(id('field-hint')).toHaveCount(0);
    await frame('play');
    await activate(id('field-menu'));
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(id('field-hint')).toBeInViewport({ ratio: 1 });
    await expect(id('field-ring')).toBeInViewport({ ratio: 1 });
    await stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      el.track = { changes: 0, jump: 0, entries: [], clipped: false };
      let previous = scene.view.origin.x;
      el.fieldGame.events.on('field-entry', entry => el.track.entries.push(entry.gate));
      scene.events.on('postupdate', () => {
        const { area, origin } = scene.view;
        const b = scene.view.bounds(scene.children.getByName('player').getBounds());
        if (b.x < area.x || b.x + b.width > area.x + area.width ||
            b.y < area.y || b.y + b.height > area.y + area.height) el.track.clipped = true;
        el.track.settled = !scene.walk.target && previous === origin.x;
        if (previous !== origin.x) el.track.changes++;
        el.track.jump = Math.max(el.track.jump, Math.abs(previous - origin.x));
        previous = origin.x;
      });
    });
    async function walk(x, expected = x) {
      // Project each tap after the trailing camera has caught up.
      await expect.poll(() => stage.evaluate(el => el.track.settled)).toBe(true);
      const p = await stage.evaluate((el, x) => el.fieldGame.scene.scenes[0].view.project({ x, y: 760 }), x);
      expect(p.x, 'target ' + x).toBeGreaterThan(0);
      expect(p.x, 'target ' + x).toBeLessThan(width);
      if (mobile) await page.touchscreen.tap(p.x, p.y);
      else await page.mouse.click(p.x, p.y);
      await expect.poll(async () => (await state()).x, { message: 'walk to ' + expected }).toBeCloseTo(expected, -1);
      await expect(id('arena-road')).toBeHidden();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await activate(cap);
    await expect(cap).toHaveAccessibleName('Гриб проснулся!');
    for (const x of mobile ? [930, 840, 740, 630] : [630]) await walk(x);
    await expect.poll(() => stage.evaluate(el => el.track.settled)).toBe(true);
    const board = id('gate-journey').locator('.gate-sign');
    await expect(board.locator('text')).toHaveText(['Путешествие', 'Скоро']);
    await expect(board).toBeInViewport({ ratio: 1 });
    await frame('west');
    // The outer end projects beyond the clipped gate. It must still be a gate press.
    const gate = await id('gate-journey').boundingBox();
    const plank = await board.locator('text').first().boundingBox();
    const x = plank.x + plank.width - 6, y = plank.y + plank.height / 2;
    expect(x).toBeGreaterThan(gate.x + gate.width);
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const x of mobile ? [720, 896, 1160, 1340, 1430] : [1430]) await walk(x);
    await walk(1570, 1450);
    await expect.poll(() => stage.evaluate(el => el.track.settled)).toBe(true);
    await frame('shore');
    await activate(id('gate-arena'));
    await expect(id('arena-road')).toBeVisible();
    await activate(id('arena-road-back'));
    await expect(id('arena-road')).toBeHidden();
    await expect(id('gate-arena')).toBeVisible();
    const track = await stage.evaluate(el => el.track);
    expect(track.entries).toEqual(['journey', 'arena']);
    expect(track.clipped).toBe(false);
    expect(track.jump).toBeLessThan(16);
    if (mobile) expect(track.changes).toBeGreaterThan(30);
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy', 'false');
    await stage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect((await state()).arriving).toBe(false);
    expect((await state()).zoom).toBe(play.zoom);
    await expect(id('field-ring')).toHaveCount(0);
    await expect(cap.locator('.wake-sleep text')).toHaveText(['z', 'z', 'Z']);
    await expect(cap.locator('.wake-title')).toHaveCount(0);
    await expect(cap).toHaveAccessibleName('Разбуди гриб');
    await expect.poll(() => stage.evaluate(el =>
      el.fieldGame.scene.scenes[0].children.getByName('veil').alpha)).toBe(0);
    await frame('sleep');
    await activate(cap.locator('.wake-sleep'));
    await expect(cap).toHaveAccessibleName('Гриб проснулся!');
  });

  test('[Req 15-Y/B2] a ground press during arrival keeps its displayed destination', async ({ page, request }) => {
    const { stage } = await open(page, request, false);
    await expect.poll(() => stage.evaluate(el => !!el.fieldGame.scene.scenes[0].arriving)).toBe(true);
    const p = await stage.evaluate(el => {
      const scene = el.fieldGame.scene.scenes[0];
      window.addEventListener('pointerdown', event => {
        el.destination = scene.view.fromClient(event, el.fieldGame.canvas.getBoundingClientRect());
      }, { capture: true, once: true });
      return scene.view.project({ x: 700, y: 760 });
    });
    if (mobile) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await expect.poll(() => stage.evaluate(el => {
      const { walk, arriving } = el.fieldGame.scene.scenes[0];
      return !arriving && !walk.target && Math.hypot(walk.foot.x - el.destination.x, walk.foot.y - el.destination.y) < 1;
    })).toBe(true);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('arena-road')).toBeHidden();
  });

  test('[Req 15-Y/G] press the western arch during the first zoom', async ({ page, request }) => {
    const { stage } = await open(page, request, false);
    const journey = page.getByTestId('gate-journey');
    await expect.poll(() => stage.evaluate(el => !!el.fieldGame.scene.scenes[0].arriving)).toBe(true);
    const b = await journey.boundingBox();
    if (mobile) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    expect(await stage.evaluate(el => el.fieldGame.scene.scenes[0].arriving)).toBe(false);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByTestId('arena-road')).toBeHidden();
  });
});
