import { mkdir, rmdir, unlink, open } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import puppeteer from 'puppeteer'
import { PNG } from 'pngjs'
import { createRequire } from 'node:module'

// Resolve the public export in the initialized hub sibling only on demand.
// Node 22.13+ can require synchronous ESM without an experimental flag.
const fromAppMaster = createRequire(new URL('../../../../app-master/package.json', import.meta.url))

export function compareFrames(reference, actual) {
  const { compareScreens } = fromAppMaster('@microwavedev/app-master/compare')
  const { results: [{ diff, id, ...result }] } = compareScreens(['pair'],
    new Map([['pair', reference]]), new Map([['pair', actual]]))
  return { result, diff: result.changed ? PNG.sync.write(diff) : null }
}

export async function save(directory, reference, actual, diff) {
  directory = resolve(directory)
  const files = { 'actual.png': actual }
  if (reference) files['reference.png'] = reference
  if (diff) files['diff.png'] = diff
  await mkdir(directory)
  const owned = []
  try {
    for (const [name, bytes] of Object.entries(files)) {
      const file = join(directory, name)
      const handle = await open(file, 'wx')
      owned.push(file)
      try { await handle.writeFile(bytes) } finally { await handle.close() }
    }
  } catch (error) {
    await Promise.allSettled(owned.map(file => unlink(file)))
    await rmdir(directory)
    throw error
  }
}

export async function showPair(page, reference, actual, result) {
  const status = result.reason === 'size' ? 'Different image sizes' :
    result.ok ? 'Identical' : result.changed + ' changed pixels'
  await page.setContent(`<!doctype html><html lang="en"><title>Image comparison</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <style>
      body{margin:16px;background:#171b22;color:#eef3fa;font:16px system-ui}
      header,main{display:flex;justify-content:space-between;gap:16px}
      main{justify-content:center}figure{margin:0;width:min(50% - 8px, var(--width))}
      figcaption{margin:16px 0 8px}span{color:#bdcada}img{display:block;height:auto}
    </style>
    <header><strong>${status}</strong><span>Esc to close</span></header>
    <main>${[reference, actual].map((png, i) => {
      const size = (i ? result.actualSize : result.expectedSize) ?? result
      const width = Math.max(result.expectedSize?.width ?? result.width, result.actualSize?.width ?? result.width)
      const label = i ? 'B · Actual' : 'A · Reference'
      return `<figure style="--width:${width}px"><figcaption>${label} <span>${size.width} × ${size.height}</span></figcaption>
        <img alt="${label}" style="width:${100 * size.width / width}%" src="data:image/png;base64,${png.toString('base64')}"></figure>`
    }).join('')}</main></html>`)
  await page.exposeFunction('dismissPair', () => page.close())
  await page.evaluate(() => addEventListener('keydown', event => {
    if (event.key === 'Escape') window.dismissPair()
  }))
}

async function review(reference, actual, result) {
  const browser = await chromium.launch({ headless: false, executablePath: puppeteer.executablePath() })
  try {
    const page = await browser.newPage({ viewport: null, offline: true })
    const closed = new Promise(resolve => page.once('close', resolve))
    await showPair(page, reference, actual, result)
    await closed
  } finally {
    await browser.close()
  }
}

export async function comparePair(reference, actual, { review: inspect, directory } = {}) {
  let left, right
  try { left = PNG.sync.read(reference) }
  catch { return { ok: false, reason: 'invalid-reference' } }
  try { right = PNG.sync.read(actual) }
  catch { return { ok: false, reason: 'invalid-actual' } }
  const { result, diff } = compareFrames(left, right)
  if (inspect) await review(reference, actual, result)
  if (directory) await save(directory, reference, actual, diff)
  return result
}
