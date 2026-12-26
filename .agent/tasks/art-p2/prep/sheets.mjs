import assert from 'node:assert/strict'
import { bufferSha256, decodePngBuffer, fileSha256, imageFileDataUrl } from '@microwavedev/backpack-game-core/tooling/image'
import hero from '../../art-q2/metrics.json' with { type: 'json' }
import batch from '../../art-p/raw/batch.json' with { type: 'json' }

export async function renderSheets(browser, metrics, save) {
  const { file, sha256 } = batch.grass_base_01
  assert.equal(fileSha256(file), sha256)
  const grass = imageFileDataUrl(file)
  const inputs = Object.entries(metrics).map(([id, row]) => {
    assert.equal(fileSha256(row.file), row.sha256)
    return { id, sha256: row.sha256, src: imageFileDataUrl(row.file), bounds: row.bounds }
  })
  const actor = { file: '.agent/home-field-workspace/candidates/art-q-v1/latest/C.png', sha256: hero.sources.C.sha256 }
  assert.equal(fileSha256(actor.file), actor.sha256)
  const results = []
  function record(name, dpr, scale, { png, css, buffer }) {
    const bytes = Buffer.from(png.split(',')[1], 'base64')
    const decoded = decodePngBuffer(bytes)
    assert.deepEqual([decoded.width, decoded.height], buffer)
    assert.deepEqual(buffer, css.map(n => dpr * n))
    save(name, bytes)
    results.push({ name, sha256: bufferSha256(bytes), dpr, scale, css, buffer })
  }
  for (const dpr of [1, 2]) {
    const page = await browser.newPage({ deviceScaleFactor: dpr })
    for (const scale of dpr === 1 ? [0, 1, 2, 4] : [1, 2, 4]) {
      const sheet = await page.evaluate(async ({ grass, inputs, scale }) => {
        const bitmap = async src => createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'premultiply' })
        const sizes = scale ? [48, 56] : [256]
        const side = scale ? scale * 72 : 256
        const backgrounds = ['#000', '#fff', '#244b35', '#b1c767', null]
        const width = side * sizes.length * backgrounds.length, height = side * inputs.length
        const canvas = document.createElement('canvas')
        canvas.width = width * devicePixelRatio
        canvas.height = height * devicePixelRatio
        const ctx = canvas.getContext('2d')
        ctx.scale(devicePixelRatio, devicePixelRatio)
        ctx.imageSmoothingQuality = 'high'
        backgrounds[4] = ctx.createPattern(await bitmap(grass), 'repeat')
        for (const [col, color] of backgrounds.entries()) {
          ctx.fillStyle = color
          ctx.fillRect(col * sizes.length * side, 0, sizes.length * side, height)
        }
        for (const [row, { src, bounds: b }] of inputs.entries()) {
          const image = await bitmap(src)
          for (let col = 0; col < sizes.length * backgrounds.length; col++) {
            if (!scale) {
              ctx.drawImage(image, col * side, row * side)
              continue
            }
            const ratio = scale * sizes[col % sizes.length] / Math.max(b.width, b.height)
            ctx.drawImage(image, (col + .5) * side - (b.x + b.width / 2) * ratio,
              (row + 1) * side - 8 * scale - (b.y + b.height) * ratio, 256 * ratio, 256 * ratio)
          }
        }
        return { png: canvas.toDataURL(), css: [width, height], buffer: [canvas.width, canvas.height] }
      }, { grass, inputs, scale })
      const name = scale ? 'dpr' + dpr + '-' + scale + 'x.png' : 'objects.png'
      record(name, dpr, scale || 'native', sheet)
    }
    // Each group compares the raw source (left) and its candidate (right) at equal visible size.
    const originals = Object.values(metrics).map(row => ({ src: imageFileDataUrl(row.source), bounds: row.raw.bounds }))
    const comparison = await page.evaluate(async ({ grass, actor, inputs, originals }) => {
      const bitmap = async src => createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'premultiply' })
      const canvas = document.createElement('canvas')
      const width = 448, height = inputs.length * 104
      canvas.width = width * devicePixelRatio
      canvas.height = height * devicePixelRatio
      const ctx = canvas.getContext('2d')
      ctx.scale(devicePixelRatio, devicePixelRatio)
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = ctx.createPattern(await bitmap(grass), 'repeat')
      ctx.fillRect(0, 0, width, height)
      const c = await bitmap(actor)
      for (const [row, input] of inputs.entries()) {
        const base = (row + 1) * 104 - 10
        const pair = await Promise.all([originals[row], input].map(async p => ({ img: await bitmap(p.src), bounds: p.bounds })))
        for (const [col, size] of [48, 56].entries()) {
          const center = 112 + col * 224
          const s = 80 / 112
          ctx.drawImage(c, 0, 0, 128, 128, center - 64 * s, base - 124 * s, 128 * s, 128 * s)
          for (const [index, { bounds: b, img }] of pair.entries()) {
            const x = center + (index ? 72 : -72)
            const k = size / Math.max(b.width, b.height)
            ctx.drawImage(img, x - (b.x + b.width / 2) * k, base - (b.y + b.height) * k, img.width * k, img.height * k)
          }
        }
      }
      return { png: canvas.toDataURL(), css: [width, height], buffer: [canvas.width, canvas.height] }
    }, { grass, actor: imageFileDataUrl(actor.file), inputs, originals })
    record('compare-dpr' + dpr + '.png', dpr, 1, comparison)
    await page.close()
  }
  return {
    grass: { file, sha256 }, actor, inputs: inputs.map(({ id, sha256 }) => ({ id, sha256, sourceHash: metrics[id].sourceHash })),
    browser: browser.version(), results
  }
}
