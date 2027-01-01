// Run in a disposable production build against a dedicated local PostgreSQL database.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createApp } from '../../app/server/create-app.js';
import { loginWithWebSession } from '../../app/server/auth.js';
import { getDb } from '../../app/server/db.js';

const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.pathname, '/portrait_qa');
assert.equal(process.env.NODE_ENV, 'production');
// Count HTTP responses including headers and 304s. Resource Timing alone
// reports synthetic transfer sizes and cached bodies on revalidation.
const app = await createApp();
let responses = [];
const server = createServer((req, res) => {
  const socket = req.socket;
  const start = socket.bytesWritten;
  const batch = responses;
  res.on('finish', () => {
    const body = Number(res.getHeader('content-length') ?? (res.statusCode === 304 ? 0 : NaN));
    batch.push({ path: req.originalUrl.split('?')[0], status: res.statusCode, body, transfer: socket.bytesWritten - start });
  });
  app(req, res);
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const portrait = path => path.startsWith('/portraits/');
function totals(filter) {
  const hits = responses.filter(r => filter(r.path));
  return [hits.length, hits.filter(r => r.status === 304).length,
    hits.reduce((n,r) => n + r.body, 0), hits.reduce((n,r) => n + r.transfer, 0)];
}

async function run(width, height, round) {
  const mobile = width === 390;
  const context = await browser.newContext({ baseURL, viewport: { width, height },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 3 : 1 });
  const { session } = await loginWithWebSession({ clientId: crypto.randomUUID() });
  await context.addInitScript(key => localStorage.sessionKey = key, session.sessionKey);
  let page;
  const pending = new Set();
  const errors = [];
  for (const step of ['cold', 'reload', 'tab', 'return']) {
    if (step !== 'reload') {
      await page?.close();
      page = await context.newPage();
      page.setDefaultTimeout(6000);
      page.on('request', r => pending.add(r));
      page.on('requestfinished', r => pending.delete(r));
      page.on('pageerror', e => errors.push(e.message));
      page.on('requestfailed', r => errors.push(r.url()));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    }
    responses = [];
    if (step === 'reload') await page.reload();
    else await page.goto('/');
    const returning = step === 'return';
    const target = returning ? '[data-testid=prep-ready]' : '[data-testid=squad-confirm]:enabled';
    await page.waitForFunction(selector => !document.querySelector('#entry-splash') &&
      document.querySelector(selector)?.getBoundingClientRect().width, target);
    const ready = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i => i.src && i.offsetWidth).map(i => i.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Math.round(performance.now());
    });
    const atReady = totals(portrait)[0];
    await page.waitForTimeout(2000);
    assert.equal(pending.size, 0);
    assert.equal(totals(portrait)[0], atReady, 'late portrait transfer');
    const cached = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(e => !e.transferSize && e.encodedBodySize).map(e => new URL(e.name).pathname));
    console.log('ENTRY', JSON.stringify({ width, round, step, ready, route: new URL(page.url()).pathname.split('/')[1],
      all: [...totals(() => true), cached.length], portraits: [...totals(portrait), cached.filter(portrait).length] }));
    assert.deepEqual(errors, []);
    assert.deepEqual(responses.filter(r => !Number.isFinite(r.body) || r.status >= 400), []);
    if (!process.argv.includes('--baseline')) {
      const [requests, , bytes] = totals(portrait);
      assert.equal(requests, step === 'cold' ? 7 : 0);
      assert.ok(bytes < (mobile ? 520_000 : 150_000));
    }
    if (!returning) {
      assert.equal(totals(portrait)[0] + cached.filter(portrait).length, 7);
      assert(!responses.some(r => /mountField|\/home-field\//.test(r.path)));
    }
    if (step === 'tab') {
      await page.getByTestId('squad-confirm').click();
      await page.getByTestId('prep-ready').waitFor();
      await page.waitForTimeout(1000);
      assert(!responses.some(r => /mountField|\/home-field\//.test(r.path)));
      assert(!responses.some(r => r.status >= 400));
    }
  }
  await context.close();
}

try {
  console.log('Chromium', browser.version());
  for (const [w,h] of [[1440,900],[390,844]]) {
    for (let i = 1; i <= 3; i++) await run(w,h,i);
  }
} finally {
  await browser.close();
  server.close();
  await (await getDb()).sequelize.close();
}
