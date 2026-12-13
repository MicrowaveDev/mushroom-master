import { chromium, request } from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';
import { createHash } from 'node:crypto';
const baseURL = 'http://127.0.0.1:4174';
const client = await request.newContext({ baseURL });
const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });
try {
  const user = await createSession(client, {});
  await api(client, user.sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  await page.addInitScript(key => localStorage.setItem('sessionKey', key), user.sessionKey);
  const png = page.waitForResponse('**/dev/thalla-draft.png');
  await page.goto('/home?field=1');
  const digest = createHash('sha256').update(await (await png).body()).digest('hex');
  assert.equal(digest, '4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5');
  await page.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft');
  await page.getByTestId('home-field-classic').click();
  await page.locator('canvas').waitFor({ state: 'detached' });
  console.log('Authenticated Vite dev, Thalla PNG', digest, 'ready, keyboard, classic teardown PASS');
} finally {
  await browser.close();
  await client.dispose();
}
