import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertImagesLoaded, assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

async function inspect(page, name, description) {
  await assertNoHorizontalOverflow(page);
  await assertImagesLoaded(page);
  const details = page.getByTestId('round-details');
  const expanded = await details.getAttribute('aria-expanded') === 'true';
  await expect(details).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(details.locator('img')).toHaveAttribute('src', /battle-scroll|data:image/);
  const buttons = page.locator(expanded ? '.round-summary' : '.round-sheet').getByRole('button');
  for (const button of await buttons.all()) await expect(button).toBeInViewport({ ratio: 1 });
  if (process.env.ROUND_MOTION_OUTPUT) {
    await captureScreenshot(page, process.env.ROUND_MOTION_OUTPUT, name + '.png', { fullPage: false, description });
  }
}

for (const [width, height, lang, reducedMotion] of [
  [375, 667, 'ru', 'no-preference'],
  [320, 568, 'en', 'reduce']
]) {
  test('[Req 9-A, 10-A, 13-A] round rewards reveal once per battle · ' + lang, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, { telegramId: 5552 });
    await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    await api(request, sessionKey, '/api/game-run/start', 'POST', { mode: 'solo' });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(({ sessionKey, lang }) => {
      localStorage.setItem('sessionKey', sessionKey);
      localStorage.setItem('mushroomPreferredLang', lang);
    }, { sessionKey, lang });
    await page.goto('/prep');
    // Pause both reveals until inspected, independent of runner speed.
    const freeze = await page.addStyleTag({ content:
      '.round-sheet .reward-values > div, .round-level i { animation-play-state: paused !important }'
    });
    const details = page.getByTestId('round-details');
    const rewards = page.getByTestId('replay-rewards');
    const rank = page.getByTestId('replay-rank');
    const medals = rewards.locator('.reward-values > div');
    const meter = rank.locator('i');
    const animated = reducedMotion === 'no-preference';
    const names = () => rewards.evaluate(el => el.getAnimations({ subtree: true }).map(a => a.animationName));
    const finalValues = async values => {
      await expect(medals.locator('b')).toHaveText(values);
      await expect(rank).toBeVisible();
      expect(await names()).toEqual([]);
      expect(await meter.evaluate(el => {
        const style = getComputedStyle(el);
        return Math.abs(new DOMMatrix(style.transform).a - Number(style.getPropertyValue('--end'))) < 0.00001;
      })).toBe(true);
    };

    for (let round = 1; round <= 2; round++) {
      await waitForPrepReady(page);
      await page.locator('.prep-ready-btn').click();
      await expect(rank).toBeVisible({ timeout: 30000 });
      await expect(medals).toHaveCount(3);
      const values = await medals.locator('b').allTextContents();
      expect(values).toEqual(Array(3).fill(expect.stringMatching(/^[+−-]?\d+$/)));
      const active = await names();
      console.log({ lang, round, active, values });
      if (animated) {
        expect(active.filter(name => name === 'field-appear')).toHaveLength(3);
        expect(active).toContain('gain');
      } else expect(active).toEqual([]);
      if (round === 1) {
        await page.keyboard.press('Tab');
        await expect(details).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(details).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('.round-summary')).toBeVisible();
        await inspect(page, lang + '-summary', 'Battle comparison overlays rewards during the first round');
        await page.locator('.round-summary .primary').click();
        await expect(details).toBeFocused();
        await finalValues(values);
        await inspect(page, lang + '-rewards', 'Final medals and level after leaving comparison');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('restore-result')).toBeFocused();
        await page.keyboard.press('Enter');
        await finalValues(values);
        await inspect(page, lang + '-restore', 'Reopened first result keeps the settled progress');
        await page.locator('.replay-result-button-full').click();
      } else {
        await freeze.evaluate(el => el.remove());
        await expect.poll(names).toEqual([]);
        await finalValues(values);
        await inspect(page, lang + '-next', 'Second round after its own reveal');
        await page.keyboard.press('Escape');
        await page.getByTestId('restore-result').click();
        await finalValues(values);
      }
    }
  });
}
