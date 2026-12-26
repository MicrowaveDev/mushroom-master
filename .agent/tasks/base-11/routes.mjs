import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { grid, isPlotCell, mapVersion, placementError, placementGeometry, withHomeBase } from '../../../app/shared/home-base/index.js'
import { radius } from '../../../app/shared/home-field/geometry.js'
import field from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' }
import { estateMap } from '../../../web/src/home-field/estate.js'
import { createWalk } from '../../../web/src/home-field/navigation/walk.js'
import { home, layouts, bench, solid, mat } from './layouts.js'

const map = estateMap(field)
const { door } = placementGeometry(home)
const corner = { x: 2408, y: 1912 }
const point = ({ x, y }) => ({ x, y })
assert.equal(radius, 28)
assert.equal(mapVersion, 2)
const catalog = readFileSync(new URL('../../../docs/home-base-art-catalog.md', import.meta.url), 'utf8')
const row = catalog.split('\n').find(line => line.startsWith('| Первая подборка после пилота'))
assert.deepEqual(row.match(/\w+_\w+/g).sort(), layouts.b.slice(2).map(p => p.objectId).sort())
const cells = Array.from({length: grid.rows * grid.cols}, (_, i) => [i % grid.cols, Math.floor(i / grid.cols)])
assert.equal(cells.filter(c => isPlotCell(...c)).length, 72)

function travel(walls, destinations, blocked = false, start = map.spawn) {
  const events = []
  const walk = createWalk(withHomeBase(map, walls), () => 'thalla', (name, data) => {
    if (name === 'field-entry') events.push(data.gate)
    if (name === 'field-cancel' && data.reason !== 'redirect') events.push(data.reason)
  })
  Object.assign(walk.foot, start)
  const stops = destinations.map(target => {
    walk.move(target)
    let steps = 0
    while (walk.target && ++steps < 3000) walk.update(16)
    assert.ok(steps > 0 && !walk.target)
    if (blocked) assert.notDeepEqual(point(walk.foot), point(target))
    else assert.deepEqual(point(walk.foot), point(target))
    return { goal: point(target), end: point(walk.foot), steps }
  })
  assert.deepEqual(events, blocked ? ['collision'] : destinations.flatMap(d => map.hotspots.filter(g => g.approach === d).map(g => g.id)))
  return { start:point(start), stops, events }
}

const report = { radius, mapVersion, door, layouts: {} }
for (const [key, items] of Object.entries(layouts)) {
  const used = new Set()
  for (const p of items) {
    assert.ok(catalog.includes('| `' + p.objectId + '` |'))
    const { w, h } = placementGeometry(p).collision
    for (let x = p.col; x < p.col + w / grid.w; x++) for (let y = p.row; y < p.row + h / grid.h; y++) {
      const cell = [x, y].join()
      assert.ok(isPlotCell(x,y) && !used.has(cell) && !['8,5', '9,5'].includes(cell))
      used.add(cell)
    }
  }
  assert.equal(placementError(items.slice(0, 3), null, bench), null)
  assert.equal(placementError(items, null, bench), 'invalid_list')
  const cover = placementGeometry(items.find(p => p.objectId === mat)).collision
  const center = { x: cover.x + cover.w / 2, y: cover.y + cover.h / 2 }
  const trip = travel(items.filter(solid), [door, corner, door, center, door, corner, map.spawn,
    ...map.hotspots.flatMap(g => [corner, g.approach, map.spawn])])
  report.layouts[key] = { items, occupied: used.size, blocked: used.size - 1, ...trip }
}
// The real mat is now walkable. Use a solid marker for this negative control.
const walls = layouts.b.filter(p => p.row === 5 || p.row === 6)
  .map(p => p.objectId === mat ? { ...p, objectId: 'test_fence_right' } : p)
assert.deepEqual(walls.map(p => [p.col, p.row].join()).sort(), ['10,5','7,5','8,6','9,6'])
const fence = [home, ...walls]
const validation = placementError(fence, null, bench)
assert.equal(validation, 'invalid_list')
report.fence = { fence, validation, allSolid: travel(fence, [door], true),
  fromSouth: travel(fence, [door], true, {x:door.x,y:1500}),
  openings: walls.map(p => ({ removed: p, ...travel(fence.filter(w => w !== p), [door]) })) }
assert.ok(Math.abs(report.fence.fromSouth.stops[0].end.y-(1408+radius))<.01)
mkdirSync(new URL('raw/', import.meta.url), { recursive:true })
writeFileSync(new URL('raw/routes.json', import.meta.url), JSON.stringify(report, null, 2))
console.log('Door, corner, mat, spawn and both portals reached in A/B. Fence stopped at', report.fence.allSolid.stops[0].end, '→ 4/4 openings restored access.')
