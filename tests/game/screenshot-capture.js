import { fieldFlags, selected } from './qa-conditions.js';
import fs from 'fs/promises';
import { evidenceDir, evidencePath } from './evidence-path.js';
import { forestEdgeEnv } from './forest-edge-env.js';
import { expect, test } from '@playwright/test';

import { createHash } from 'node:crypto';
import path from 'node:path';

const digest = value => createHash('sha256').update(value).digest('hex');

async function save(page, dir, name, png, diagnostics, options = {}) {
  const info = test.info();
  const context = await page.evaluate(() => ({
    language: document.documentElement.lang.split('-')[0] || 'und',
    dpr: devicePixelRatio,
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'normal',
    touch: navigator.maxTouchPoints > 0,
    estate: window.fieldEstate === true,
    fieldOverride: new URLSearchParams(location.search).get('field') === '1',
    field: document.querySelector('[data-testid="field-static"]') ? 'static' :
      document.querySelector('[data-testid="home-field-stage"]') ? 'stage' : 'none'
  }));
  const conditions = {
    scenario: options.scenario || [path.basename(info.file), ...info.titlePath.slice(1)].join('/'),
    state: name, project: info.project.name || 'default',
    browser: page.context().browser()?.browserType().name() || 'chromium',
    ...diagnostics.viewport, ...context,
    ...fieldFlags(process.env, page),
    fixture: options.fixture || 'default',
    mode: diagnostics.selector || (options.fullPage === false ? 'viewport' : 'page')
  };
  const manifest = {
    ...diagnostics, schema: 1, screenshot: name, conditions, key: digest(JSON.stringify(conditions)),
    run: process.env.MUSHROOM_CAPTURE_RUN, seq: Number(process.env.MUSHROOM_SEQUENCE),
    testId: info.testId, retry: info.retry, repeat: info.repeatEachIndex, worker: info.workerIndex,
    revision: process.env.MUSHROOM_REVISION, captured: new Date().toISOString(),
    description: options.description || info.title + ' · ' + name.slice(0,-4).replace(/[-_]/g,' '),
    sha: digest(png), pixels: { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
  };
  if (!options.forestEdge && !selected(name, manifest.key)) return;
  await fs.writeFile(evidencePath(name, dir), png, { flag: 'wx' });
  await fs.writeFile(evidencePath(name.replace(/\.png$/, '.json'), dir),
    JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
}

export async function captureScreenshot(page, dir, name, options = {}) {
  if (!options.forestEdge && !selected(name)) return;
  dir = options.forestEdge ? forestEdgeEnv().output : evidenceDir();

  if (!options.preserveScroll) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() => window.scrollY === 0);
  }

  const diagnostics = await page.evaluate(() => {
    const broken = [];
    for (const img of Array.from(document.querySelectorAll('img'))) {
      if (img.naturalWidth === 0) {
        broken.push({ src: img.src, alt: img.alt || '' });
        img.style.outline = '3px solid #ff0040';
        img.style.outlineOffset = '-3px';
        img.style.background = 'rgba(255, 0, 64, 0.18)';
      }
    }
    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
      .map((h) => h.textContent.trim())
      .filter(Boolean)
      .slice(0, 10);
    const doc = document.documentElement;
    const bodyText = document.body?.innerText || '';
    const rawStatusTokens = Array.from(new Set(
      (bodyText.match(/^(pending|accepted|declined|completed|abandoned|active)$/gm) || [])
        .map((token) => token.toLowerCase())
    ));
    return {
      broken,
      headings,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      document: {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        scrollHeight: doc.scrollHeight,
        clientHeight: doc.clientHeight,
        scrollY: window.scrollY
      },
      overflowX: doc.scrollWidth > doc.clientWidth,
      rawStatusTokens
    };
  });

  await save(page, dir, name, await page.screenshot({ fullPage: options.fullPage ?? true }), {
    ...options.metrics,
    viewport: diagnostics.viewport,
    headings: diagnostics.headings,
    brokenImages: diagnostics.broken,
    document: diagnostics.document,
    overflowX: diagnostics.overflowX,
    rawStatusTokens: diagnostics.rawStatusTokens
  }, options);
}

export async function captureElementScreenshot(page, dir, selector, name) {
  if (!selected(name)) return;
  dir = evidenceDir();
  const locator = page.locator(selector);
  await expect(locator).toBeVisible();

  const diagnostics = await locator.evaluate((element) => {
    const broken = [];
    for (const img of Array.from(element.querySelectorAll('img'))) {
      if (img.naturalWidth === 0) {
        broken.push({ src: img.src, alt: img.alt || '' });
        img.style.outline = '3px solid #ff0040';
        img.style.outlineOffset = '-3px';
        img.style.background = 'rgba(255, 0, 64, 0.18)';
      }
    }
    const headings = Array.from(element.querySelectorAll('h1, h2, h3'))
      .map((h) => h.textContent.trim())
      .filter(Boolean)
      .slice(0, 10);
    const rect = element.getBoundingClientRect();
    return {
      broken,
      headings,
      element: {
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      },
      viewport: { width: window.innerWidth, height: window.innerHeight }
    };
  });

  await save(page, dir, name, await locator.screenshot(), {
    selector, viewport: diagnostics.viewport, element: diagnostics.element,
    headings: diagnostics.headings, brokenImages: diagnostics.broken,
    ...await page.evaluate(() => ({
      document: { scrollY }, overflowX: document.documentElement.scrollWidth > innerWidth,
      rawStatusTokens: [...new Set(document.body.innerText.match(/^(pending|accepted|declined|completed|abandoned|active)$/gm) || [])]
    }))
  });
}

export async function assertImagesLoaded(page) {
  // During autoplay an attack can replace the icons between a wait and a second DOM read.
  await expect.poll(() => page.locator('img').evaluateAll(imgs =>
    imgs.filter(img => !img.complete || !img.naturalWidth).map(img => img.src)
  ), { timeout: 5000, message: 'Images still loading or broken' }).toEqual([]);
}

export async function assertNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow: scrollWidth ${metrics.scrollWidth} > clientWidth ${metrics.clientWidth}`
  ).toBeLessThanOrEqual(metrics.clientWidth);
}

export async function assertAtTop(page) {
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY, `Expected screen to be scrolled to top, got scrollY=${scrollY}`).toBe(0);
}
