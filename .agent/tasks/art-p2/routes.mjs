import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import { grid, isPlotCell, mapVersion, placementGeometry, withHomeBase } from '../../../app/shared/home-base/index.js'
import { radius } from '../../../app/shared/home-field/geometry.js'
import field from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' }
import { estateMap } from '../../../web/src/home-field/estate.js'
import { createWalk } from '../../../web/src/home-field/navigation/walk.js'
import { home, layouts, hedge, mat, at, solid, repeated } from './layouts.js'

const map = estateMap(field)
const { door } = placementGeometry(home)
const corner = { x: 2408, y: 1912 }
const point = ({ x, y }) => ({ x, y })
assert.equal(radius, 28)
assert.equal(mapVersion, 2)
const center = p => {
  const { x, y, w, h } = placementGeometry(p).collision
  return { x:x+w/2, y:y+h/2 }
}
function travel(items, goals, start = map.spawn, blocked = false) {
  const events = []
  const walls = items.filter(solid)
  const sceneMap = withHomeBase(map, walls)
  assert.equal(sceneMap.collision.length, map.collision.length + walls.length)
  const walk = createWalk(sceneMap, () => 'thalla', (name, data) => {
    if (name === 'field-entry') events.push(data.gate)
    if (name === 'field-cancel' && data.reason !== 'redirect') events.push(data.reason)
  })
  Object.assign(walk.foot, start)
  const stops = goals.map(goal => {
    walk.move(goal)
    let steps = 0
    while (walk.target && ++steps < 3000) walk.update(16)
    assert.ok(steps > 0 && !walk.target)
    if (blocked) assert.notDeepEqual(point(walk.foot), point(goal))
    else assert.deepEqual(point(walk.foot), point(goal))
    return { goal:point(goal), end:point(walk.foot), steps }
  })
  assert.deepEqual(events, blocked ? ['collision'] : goals.flatMap(d => map.hotspots.filter(g => g.approach === d).map(g => g.id)))
  return { start:point(start), stops, events }
}

const report = { radius, mapVersion, door, layouts:{} }
for (const [key, items] of Object.entries(layouts)) {
  const used = new Set()
  for (const p of items) {
    const {w,h} = placementGeometry(p).collision
    const n = p === home ? 2 : 1
    assert.deepEqual([w,h], [n*grid.w,n*grid.h])
    for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
      const pair = [p.col+i,p.row+j]
      assert.ok(isPlotCell(...pair) && !used.has(pair.join()) && !['8,5','9,5'].includes(pair.join()))
      used.add(pair.join())
    }
  }
  assert.equal(used.size,10)
  const moss = center(items.find(p=>p.objectId===mat))
  const trip = travel(items,[door,corner,door,moss,door,corner,map.spawn,
    ...map.hotspots.flatMap(g => [corner,g.approach,map.spawn])])
  const approach = key==='c' ? travel(items,[center(at(mat,7,5)),door,center(at(mat,8,6)),door]) : null
  report.layouts[key] = { items, occupied:used.size, blocked:used.size-1, trip, approach }
}
// Real solid hedge in the opening, independent of how BASE-12 filters ground cover.
const walls = layouts.b.filter(p => p.row===5 || p.row===6).map(p=>solid(p)?p:at(hedge,p.col,p.row))
assert.deepEqual(walls.map(p=>[p.col,p.row].join()).sort(), ['10,5','7,5','8,6','9,6'])
const fence = [home,...walls]
report.fence = { fence, allSolid:travel(fence,[door],map.spawn,true),
  fromSouth:travel(fence,[door],{x:door.x,y:1500},true),
  openings:walls.map(p=>({removed:p,...travel(fence.filter(w=>w!==p),[door])})) }
assert.ok(Math.abs(report.fence.fromSouth.stops[0].end.y-(1408+radius))<.01)
report.repeat = travel(repeated,[door,corner,door,map.spawn])
mkdirSync(new URL('raw/', import.meta.url), {recursive:true})
writeFileSync(new URL('raw/routes.json', import.meta.url),JSON.stringify(report,null,2))
console.log('Door, corner, spawn and gates reached. Two solid hedges close fence, 4/4 openings restore access.')
