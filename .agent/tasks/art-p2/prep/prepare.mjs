import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright'
import { fileSha256, bufferSha256, decodePngBuffer } from '@microwavedev/backpack-game-core/tooling/image'
import { inspect } from './inspect.mjs'
import { renderSheets } from './sheets.mjs'
import refs from '../prompts/refs.json' with { type: 'json' }

const root = '.agent/tasks/art-p2/'
const latest = '.agent/home-field-workspace/candidates/art-p2/latest/'
const ids = ['star_dew_basin', 'ramaria_hedge', 'amber_tea_table']
const args = process.argv.slice(2)
const verify = args.includes('--verify')
const selected = args.filter(arg => arg !== '--verify')
assert.ok(selected.length === 0 || (selected.length === 1 && ids.includes(selected[0])))
function save(file, bytes) {
  const sha256 = bufferSha256(bytes)
  if (verify || fs.existsSync(file)) assert.equal(fileSha256(file), sha256, 'Changed bytes ' + file)
  else fs.writeFileSync(file, bytes, { flag: 'wx' })
  return sha256
}
const saveJson = (name, value) => save(root + 'prep/' + name, Buffer.from(JSON.stringify(value, null, 2) + '\n'))

function checkSource(id) {
  const log = root + 'originals/' + id + '.json'
  const meta = JSON.parse(fs.readFileSync(log, 'utf8'))
  assert.equal(meta.id, id)
  assert.equal(meta.tool, 'image_gen.imagegen')
  assert.equal(meta.transparent_background, true)
  assert.ok(Date.parse(meta.startedAt) < Date.parse(meta.endedAt))
  assert.equal(meta.promptPath, root + 'prompts/' + id + '.txt')
  assert.equal(fileSha256(meta.promptPath), meta.promptSha256)
  assert.deepEqual(meta.references, refs.map((path, i) => ({ order: i + 1, path, sha256: fileSha256(path) })))
  // Calls happened in the original clone. Check ordered suffixes and bytes after relocation.
  assert.equal(meta.referenced_image_paths.length, refs.length)
  refs.forEach((p, i) => assert.ok(meta.referenced_image_paths[i].endsWith('/' + p)))
  assert.equal(meta.source, root + 'originals/' + id + '.png')
  const original = fs.readFileSync(meta.source)
  assert.equal(bufferSha256(original), meta.sha256)
  assert.equal(meta.returnedSha256, meta.sha256)
  assert.equal(original.length, meta.bytes)
  const raw = inspect(decodePngBuffer(original), id)
  assert.deepEqual([raw.width, raw.height], [meta.width, meta.height])
  assert.ok(Math.max(raw.width, raw.height) >= 1024, 'Source too small ' + id)
  return { id, log, logSha256: fileSha256(log), original, source: meta.source, sourceHash: meta.sha256, raw }
}

const items = (selected.length ? selected : ids).map(checkSource)
assert.equal(new Set(items.map(item => item.sourceHash)).size, items.length, 'Duplicate raw image')
if (!verify) fs.mkdirSync(latest, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const metrics = {}
  for (const { id, original, ...proof } of items) {
    const png = await page.evaluate(async src => {
      const img = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'premultiply' })
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 256
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      const s = 256 / Math.max(img.width, img.height)
      ctx.drawImage(img, (256 - img.width * s) / 2, (256 - img.height * s) / 2, img.width * s, img.height * s)
      return canvas.toDataURL().split(',')[1]
    }, 'data:image/png;base64,' + original.toString('base64'))
    const bytes = Buffer.from(png, 'base64')
    const info = inspect(decodePngBuffer(bytes), id)
    assert.deepEqual([info.width, info.height], [256, 256])
    assert.equal(info.components, 1, id + ' disconnected shape')
    assert.ok(info.edges.every(e => !e.light && !e.magenta), id + ' possible halo')
    const file = latest + id + '.png'
    metrics[id] = { file, sha256: save(file, bytes), ...info, ...proof }
    console.log(id, metrics[id].sha256, info.bounds, info.anchor)
  }
  await page.close()
  if (!selected.length) {
    const sheets = await renderSheets(browser, metrics, (name, bytes) => save(root + 'prep/' + name, bytes))
    console.log('sheets.json', saveJson('sheets.json', sheets))
    console.log('metrics.json', saveJson('metrics.json', metrics))
  }
} finally {
  await browser.close()
}
