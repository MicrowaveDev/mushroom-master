import assert from 'node:assert/strict'
import { alphaBounds, connectedComponents, connectedComponentsFromMask } from '@microwavedev/backpack-game-core/tooling/image-analysis'

// Diagnostic masks only. Never write these thresholds back to the image.
export function inspect(image, id) {
  const { width, height, rgba } = image
  const alpha = { zero: 0, near: 0, intermediate: 0, opaque: 0, solid240plus: 0 }
  const clear = new Uint8Array(width * height)
  for (let i = 0; i < clear.length; i++) {
    const a = rgba[i * 4 + 3]
    alpha[a === 0 ? 'zero' : a < 8 ? 'near' : a < 255 ? 'intermediate' : 'opaque']++
    if (a >= 240) alpha.solid240plus++
    if (a <= 16) clear[i] = 1
  }
  assert.ok(alpha.zero && alpha.intermediate && alpha.solid240plus, id + ' requires transparent, soft and solid coverage')
  const { x, y, width: w, height: h } = alphaBounds(image, { threshold: 16 })
  const padding = [x, y, width - x - w, height - y - h]
  assert.ok(Math.min(...padding) > 0, id + ' clipped silhouette')
  const parts = connectedComponents(image, { threshold: 16, connectivity: 8 })
  const holes = connectedComponentsFromMask({ width, height, data: clear })
    .filter(area => !area.touchesRectEdge)
  const contact = { pixels: 0, minX: width, maxX: -1 }
  const edges = [16, 127].map(threshold => {
    const counts = { threshold, samples: 0, light: 0, magenta: 0 }
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
      const i = (row * width + col) * 4
      if (rgba[i + 3] <= threshold) continue
      if (threshold === 16 && row >= y + h - Math.ceil(h * .03)) {
        contact.pixels++
        contact.minX = Math.min(contact.minX, col)
        contact.maxX = Math.max(contact.maxX, col)
      }
      // Include enclosed holes, where a bright matte would also be visible.
      if (rgba[i - 1] > threshold && rgba[i + 7] > threshold &&
        rgba[i - width * 4 + 3] > threshold && rgba[i + width * 4 + 3] > threshold) continue
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
      counts.samples++
      if (r >= 245 && g >= 220 && b >= 195) counts.light++
      if (r >= 220 && g <= 40 && b >= 220) counts.magenta++
    }
    return counts
  })
  return {
    width, height, alpha, bounds: { x, y, width: w, height: h }, padding, anchor: [x + w / 2, y + h],
    contact, components: parts.length, detachedPixels: parts.slice(1).reduce((n, p) => n + p.pixels, 0),
    holes: holes.length, largestHoles: holes.slice(0, 3).map(({ x, y, pixels }) => ({ x, y, pixels })), edges
  }
}
