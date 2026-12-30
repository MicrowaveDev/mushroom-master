import fs from 'fs/promises';
import { evidenceDir, evidencePath } from './evidence-path.js';
import { forestEdgeEnv } from './forest-edge-env.js';
import { expect } from '@playwright/test';

// Shared screenshot helper used by all four game specs. Two things make this
// different from a plain `page.screenshot()`:
//
// 1. Before the capture, it injects a red outline + semi-transparent fill on
//    every <img> whose `naturalWidth === 0`. Broken portraits become visually
//    obvious at any zoom level, so an agent reviewing a thumbnail can't miss
//    them. (The previous `onboarding-desktop.png` that shipped broken Thalla /
//    Lomie / Kirt portraits slipped past review precisely because the
//    placeholder icons were too small to notice in a fullPage capture.)
//
// 2. Alongside the .png, it writes a .json sidecar manifest listing the
//    viewport, visible headings, and every broken-image src. An agent can
//    grep the sidecar instead of squinting at pixels — and the broken-image
//    list is the authoritative answer, not a judgment call.
//
// Tests may still call `assertImagesLoaded(page)` if they want a hard
// failure. Capture itself never throws so the annotated image and manifest
// always exist on disk, even when a downstream assertion fails.

export async function captureScreenshot(page, dir, name, options = {}) {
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
      (bodyText.match(/\b(pending|accepted|declined|completed|abandoned|active)\b/gi) || [])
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

  await fs.writeFile(evidencePath(name, dir), await page.screenshot({
    fullPage: options.fullPage ?? true
  }), { flag: 'wx' });

  const manifest = {
    screenshot: name,
    ...(options.description ? { description: options.description } : {}),
    viewport: diagnostics.viewport,
    headings: diagnostics.headings,
    brokenImages: diagnostics.broken,
    document: diagnostics.document,
    overflowX: diagnostics.overflowX,
    rawStatusTokens: diagnostics.rawStatusTokens
  };
  const jsonName = name.replace(/\.png$/, '.json');
  await fs.writeFile(evidencePath(jsonName, dir), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
}

export async function captureElementScreenshot(page, dir, selector, name) {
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

  await fs.writeFile(evidencePath(name, dir), await locator.screenshot(), { flag: 'wx' });

  const jsonName = name.replace(/\.png$/, '.json');
  await fs.writeFile(evidencePath(jsonName, dir), JSON.stringify({
    screenshot: name,
    selector,
    viewport: diagnostics.viewport,
    element: diagnostics.element,
    headings: diagnostics.headings,
    brokenImages: diagnostics.broken
  }, null, 2) + '\n', { flag: 'wx' });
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
