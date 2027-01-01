import { overrideField } from './qa-conditions.js';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';

test.use({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });

const start = '/api/game-run/start';

for (const lang of ['ru', 'en']) {
  for (const fault of ['lost', 'offline', 'uncommitted', 'rejected']) {
    test(`[Req 15-B/C/K] field start recovery · ${lang} · ${fault}`, async ({ page, request }) => {
      await resetDevDb(request);
      const { sessionKey } = await createSession(request, { tutorialEnabled: fault === 'lost' });
      await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
      await api(request, sessionKey, '/api/settings', 'POST', { lang });
      await page.addInitScript(({ sessionKey, lang }) => {
        localStorage.setItem('sessionKey', sessionKey);
        localStorage.setItem('mushroomPreferredLang', lang);
      }, { sessionKey, lang });
      const offline = fault === 'offline' || fault === 'uncommitted';
      let reads = 0;
      await page.route('**/api/bootstrap', async route => {
        reads++;
        if (offline && reads === 2) return route.abort('failed');
        const response = await route.fetch();
        const json = await response.json();
        // The lost-response case also exercises the original grass cue.
        overrideField(page, json.data.homeField, fault === 'lost'
          ? { enabled: true, roots: false } : { enabled: true });
        await route.fulfill({ response, json });
      });
      await page.goto('/home');
      const action = page.getByTestId('field-action');
      await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy', 'false');
      if (fault === 'lost') {
        await page.setViewportSize({ width: 348, height: 620 });
        await page.evaluate(async () => {
          document.documentElement.style.fontSize = '125%';
          await document.fonts.ready;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        await expect(page.getByTestId('tutorial-popup')).toHaveCount(0);
        const stage = page.getByTestId('home-field-stage');
        const hero = () => stage.evaluate(el => {
          const scene = el.fieldGame.scene.scenes[0];
          const player = scene.children.getByName('player');
          return { visible: player.visible, ...scene.view.bounds(player.getBounds()) };
        });
        const spawn = await hero();
        expect(spawn.visible).toBe(true);
        const journey = await page.locator('.field-gate--journey span').boundingBox();
        const arena = await page.locator('.field-gate--arena span').boundingBox();
        expect(journey.x + journey.width).toBeLessThan(arena.x);
        expect(Math.max(journey.y + journey.height, arena.y + arena.height)).toBeLessThan(spawn.y);
        const ring = await page.getByTestId('field-ring').boundingBox();
        expect(spawn.y + spawn.height).toBeLessThan(ring.y - 10);
        await page.touchscreen.tap(ring.x + ring.width / 2, ring.y + ring.height / 2);
        await expect(page.getByTestId('field-ring')).toHaveCount(0);
        expect((await hero()).y).toBeGreaterThan(spawn.y);
      }
      const visits = [], starts = [];
      page.on('framenavigated', frame => {
        if (frame === page.mainFrame()) visits.push(new URL(frame.url()).pathname);
      });
      page.on('request', req => {
        if (new URL(req.url()).pathname === start) starts.push(req.method());
      });
      const held = Promise.withResolvers(), release = Promise.withResolvers();
      await page.route('**' + start, async route => {
        if (fault === 'uncommitted') return route.abort('failed');
        if (fault === 'rejected') return route.fulfill({ status: 409, json: { error: 'Rejected' } });
        const response = await route.fetch();
        held.resolve(response);
        await release.promise;
        await route.abort('failed');
      }, { times: 1 });
      await action.tap();
      await expect(page.getByTestId('arena-road')).toBeVisible();
      await page.getByTestId('field-action').press('Enter');
      let committed;
      if (fault === 'lost' || fault === 'offline') {
        const response = await held.promise;
        expect(response.status()).toBe(200);
        committed = (await response.json()).data;
        await expect(action).toBeDisabled();
        await page.keyboard.press('Enter');
        release.resolve();
      }
      if (fault !== 'lost') {
        await expect(action).toHaveAccessibleName(fault === 'rejected' ? /Попробовать снова|Retry/ : /Проверить забег|Check run/);
        expect(starts).toEqual(['POST']);
        expect(visits).toEqual(['/home']);
        await expect(action).toBeEnabled();
        await action.press('Enter');
      }
      if (fault === 'uncommitted') {
        await expect(action).toHaveAccessibleName(/Попробовать снова|Retry/);
        expect(reads).toBe(3);
        expect(starts).toEqual(['POST']);
        expect((await api(request, sessionKey, '/api/bootstrap')).battleLimit.used).toBe(0);
        await expect(action).toBeEnabled();
        await action.tap();
      }
      await waitForPrepReady(page);
      const fresh = await api(request, sessionKey, '/api/bootstrap');
      expect(fresh.activeGameRuns).toHaveLength(1);
      const run = fresh.activeGameRun;
      expect(run).toMatchObject({ mode: 'solo', mushroomId: 'thalla', status: 'active' });
      if (committed) expect(run.id).toBe(committed.id);
      expect(fresh.battleLimit.used).toBe(1);
      expect(await page.locator('.shop-item').evaluateAll(nodes => nodes.map(n => n.dataset.artifactId)))
        .toEqual(run.shopOffer);
      expect(visits).toEqual(['/home', '/game-run/' + run.id]);
      expect(starts).toEqual(!committed ? ['POST', 'POST'] : ['POST']);
      expect(reads).toBe(offline ? 3 : 2);
    });
  }
}
