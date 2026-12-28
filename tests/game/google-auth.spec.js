import path from 'path';
import { test, expect } from '@playwright/test';
import { googleReturnCsp, googleReturnHtml } from '../../app/server/google-return.js';
import { resetDevDb, createSession } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';
import { repoRoot } from '../../app/shared/repo-root.js';

const shots = path.join(repoRoot, '.agent/tasks/google-auth/raw/screenshots');
const clientId = 'test.apps.googleusercontent.com';

async function setupGoogle(page, { enabled = true, fail = false, dev = false } = {}) {
  await page.route('**/api/app-config', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.data, {
      localDevAuthEnabled: dev,
      googleAuthEnabled: enabled, googleClientId: enabled ? clientId : '',
      googleLoginUri: `${new URL(route.request().url()).origin}/api/auth/google/callback`
    });
    await route.fulfill({ response, json: body });
  });
  await page.route('https://accounts.google.com/gsi/client*', (route) => fail
    ? route.abort()
    : route.fulfill({ contentType: 'text/javascript', body: `
      window.google = { accounts: { id: {
        initialize(config) { window.googleConfig = config; },
        renderButton(element, options) {
          window.googleButton = options;
          const button = document.createElement('button');
          button.textContent = options.locale === 'ru' ? 'Войти через Google' : 'Sign in with Google';
          button.style.cssText = 'background:#131314;color:white;border:0;height:40px;min-height:40px;border-radius:22px;width:100%;font:500 15px Arial';
          button.style.width = options.width + 'px';
          button.onclick = () => {
            const form = document.createElement('form');
            form.method = 'POST'; form.action = window.googleConfig.login_uri;
            document.body.appendChild(form); form.submit();
          };
          element.appendChild(button);
        }
      } } };
    ` }));
}

test('[Flow A] Google browser button and session handoff reach first pick', async ({ page, request }) => {
  await resetDevDb(request);
  // The API tests independently cover verified Google credentials. This test
  // substitutes the external GIS provider and uses a real local session to
  // exercise redirect HTML, localStorage, bootstrap and first pick together.
  const session = await createSession(request, { telegramId: 918273, username: 'google_journey' });
  await setupGoogle(page);
  await page.route('**/api/auth/google/callback', (route) => route.fulfill({
    contentType: 'text/html', headers: { 'Content-Security-Policy': googleReturnCsp('test') },
    body: googleReturnHtml({ sessionKey: session.sessionKey, nonce: 'test' })
  }));
  await page.goto('/');
  const google = page.getByTestId('google-sign-in');
  await expect(google.getByRole('button')).toBeVisible();
  expect(await page.evaluate(() => window.googleButton)).toMatchObject({ theme: 'filled_black', text: 'signin_with' });
  await expect(page.locator('.auth-more')).toHaveCount(0);
  expect(await page.evaluate(() => window.googleConfig)).toMatchObject({ client_id: clientId, ux_mode: 'redirect' });
  for (const [name, viewport] of [['mobile', { width: 375, height: 667 }], ['desktop', { width: 1280, height: 800 }]]) {
    await page.setViewportSize(viewport);
    await assertImagesLoaded(page);
    const telegram = await page.locator('.auth-cta').boundingBox();
    const provider = await google.boundingBox();
    expect(provider.y).toBeGreaterThan(telegram.y + telegram.height);
    expect(provider.width).toBeCloseTo(telegram.width, 0);
    expect(provider.height).toBeCloseTo(telegram.height, 0);
    await expect(google).toHaveCSS('border-radius', await page.locator('.auth-cta').evaluate(el => getComputedStyle(el).borderRadius));
    await expect(google).toHaveCSS('border-color', 'rgb(255, 215, 130)');
    await expect.poll(() => page.evaluate(() => window.googleButton.width)).toBe(Math.round(provider.width) - 4);
    await assertNoHorizontalOverflow(page);
    for (const button of await page.locator('.auth-screen button').all()) await expect(button).toBeInViewport();
    await captureScreenshot(page, shots, `google-auth-${name}.png`, {
      description: 'Regular browser auth screen with stubbed GIS button, Telegram sign-in and language controls; external Google rendering is not covered.'
    });
  }
  await google.getByRole('button').click();
  await expect(page.locator('.entry-pick')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sessionKey'))).toBe(session.sessionKey);
  await page.reload();
  await expect(page.locator('.entry-pick')).toBeVisible();
});

test('[Flow A] Google disabled and Telegram contexts hide the Google button', async ({ page }) => {
  await setupGoogle(page, { enabled: false });
  await page.goto('/');
  await expect(page.locator('.auth-screen')).toBeVisible();
  await expect(page.getByTestId('google-sign-in')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
  await setupGoogle(page);
  await page.addInitScript(() => { window.Telegram = { WebApp: { initData: '', ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {} } }; });
  await page.reload();
  await expect(page.locator('.auth-screen')).toBeVisible();
  await expect(page.getByTestId('google-sign-in')).toHaveCount(0);
});

test('[Flow A] Google script failure leaves Telegram login available', async ({ page }) => {
  await setupGoogle(page, { fail: true });
  await page.goto('/');
  await expect(page.locator('.auth-screen')).toBeVisible();
  await expect(page.getByRole('button', { name: /Telegram/i }).first()).toBeVisible();
  await expect(page.locator('body')).toContainText('Не удалось войти через Google');
});

test('[Flow A] secondary sign-ins expand below Google without changing scene', async ({ page }) => {
  await setupGoogle(page, { dev: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const google = page.getByTestId('google-sign-in');
  const more = page.locator('.auth-more');
  await expect(google.getByRole('button')).toBeVisible();
  await assertImagesLoaded(page);
  for (const [width, height] of [[320,568], [390,844], [1440,900]]) {
    await page.setViewportSize({ width, height });
    for (const expanded of [false, true]) {
      await expect(more).toHaveAttribute('aria-expanded', String(expanded));
      await expect(page.locator('.drifting-background')).toHaveAttribute('data-scene', 'a');
      await expect(page.locator('.auth-actions .ghost')).toBeVisible({ visible: expanded });
      const provider = await google.boundingBox();
      expect((await more.boundingBox()).y).toBeGreaterThan(provider.y + provider.height);
      await assertNoHorizontalOverflow(page);
      for (const button of await page.locator('.auth-actions button:visible').all()) {
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      await page.mouse.move(0, 0);
      await captureScreenshot(page, path.join(repoRoot, '.agent/tasks/auth-ui/raw'),
        'google-' + width + (expanded ? '-open' : '') + '.png', {
          fullPage: false, description: 'Telegram and simulated dark Google button with a gold outline. Other sign-ins ' + (expanded ? 'expanded.' : 'collapsed.')
        });
      await more.click();
    }
  }
});

test('[Flow A] entry splash works before JavaScript loads and gives way to login', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('mushroomPreferredLang', 'en'));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/*.js', async route => { await gate; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  try {
    const splash = page.locator('#entry-splash');
    await expect(splash).toContainText('Loading the game');
    await expect(splash.locator('.roots')).toBeInViewport({ ratio: 1 });
    await expect(splash.locator('img')).toHaveAttribute('src', '/brand/logo-en.webp');
    expect(await splash.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  } finally {
    release();
  }
  await expect(page.locator('.auth-cta')).toBeVisible();
  await expect(page.locator('#entry-splash')).toHaveCount(0);
});

test('[Flow A] Google callback handles unavailable storage and rejected credentials', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new Error('Storage disabled'); };
  });
  for (const sessionKey of ['test-key', '']) {
    await page.route('**/api/auth/google/callback', route => route.fulfill({
      contentType: 'text/html', headers: { 'Content-Security-Policy': googleReturnCsp('test') },
      body: googleReturnHtml({ nonce: 'test', sessionKey })
    }), { times: 1 });
    await page.goto('/api/auth/google/callback');
    await expect(page.locator('#entry-splash')).toHaveCSS('position', 'fixed');
    await expect(page.locator('.message')).toContainText(sessionKey ? 'сохранять данные' : 'Не удалось войти');
    await expect(page.getByRole('link')).toHaveAttribute('href', '/');
  }
});
