// Independent geometric witness for every allowed three-item layout.
// Run from the repository root with node .agent/tasks/base-8b/verify-triples.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { grid, footprint, placementError, placementGeometry } from '../../../app/shared/home-base/index.js';
import { inside, contact, radius } from '../../../app/shared/home-field/geometry.js';
import field from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { estateMap } from '../../../web/src/home-field/estate.js';

const map = estateMap(field);
const lamp = 'mushroom_lantern';
const bench = 'oyster_bench';
const home = 'mushroom_house';
assert.equal(radius, 28);
assert.deepEqual(footprint(bench), footprint(lamp));
assert.equal(grid.w, grid.h);
const half = grid.w / 2;
const houses = [], small = [];
for (let row = 0; row < grid.rows; row++) for (let col = 0; col < grid.cols; col++) {
  for (const [objectId, list] of [[home, houses], [lamp, small]]) {
    const site = { objectId, col, row };
    if (!placementError([site])) list.push(site);
  }
}
assert.equal(small.length, 72);
assert.equal(houses.length, 47);

const points = [];
const edges = [];
const at = (x, y) => points.findIndex(p => p.x === x && p.y === y);
for (let y = grid.y; y <= 1912; y += half) {
  for (let x = grid.x - half; x <= 2408; x += half) {
    const a = { x, y };
    assert(inside(a, map.walkBounds));
    const i = points.push(a) - 1;
    for (const j of [at(x - half, y), at(x, y - half)]) {
      if (j < 0) continue;
      const b = points[j];
      if (map.hotspots.some(g => contact(a, b, g.rect, 0) <= 1)) continue;
      if (map.collision.some(w => contact(a, b, w) <= 1)) continue;
      edges.push([i, j], [j, i]);
    }
  }
}
const start = at(map.spawn.x, map.spawn.y);
const corner = at(2408, 1912);
assert(start >= 0 && corner >= 0);
const adjacency = points.map(() => []);
for (const [index, [i]] of edges.entries()) adjacency[i].push(index);
const targets = Int32Array.from(edges, ([, j]) => j);
function blocked(p) {
  const { collision } = placementGeometry(p);
  return Uint8Array.from(edges, ([i,j]) => contact(points[i], points[j], collision) <= 1);
}
for (const gate of map.hotspots) {
  assert(inside(gate.approach, gate.rect));
  for (const wall of [...map.collision, ...[...small, ...houses].map(p => placementGeometry(p).collision)]) {
    assert(contact(map.spawn, gate.approach, wall) > 1);
    assert(contact(gate.approach, map.spawn, wall) > 1);
  }
  for (const other of map.hotspots) if (other !== gate) assert(contact(map.spawn, gate.approach, other.rect, 0) > 1);
}

const queue = new Int32Array(points.length);
const seen = new Int32Array(points.length);
let runs = 0;
function reaches(door, a, b, c) {
  seen[start] = ++runs;
  queue[0] = start;
  let end = 1;
  for (let first = 0; first < end; first++) {
    for (const k of adjacency[queue[first]]) {
      const j = targets[k];
      if (seen[j] === runs || a[k] || b[k] || c[k]) continue;
      seen[j] = runs;
      queue[end++] = j;
    }
    if (seen[door] === runs && seen[corner] === runs) return true;
  }
  return false;
}
const obstacles = small.map(blocked);
const counts = { overlap: 0, blocked_path: 0, legal: 0 };
const byHouse = [];
for (const h of houses) {
  const solid = blocked(h);
  const { door } = placementGeometry(h);
  const destination = at(door.x, door.y);
  assert(destination >= 0);
  let placements = 0;
  for (let i = 0; i < small.length; i++) for (let j = i + 1; j < small.length; j++) {
    const items = [h, small[i], { ...small[j], objectId: bench }];
    const reason = placementError(items, null, bench);
    const swap = [h, { ...small[i], objectId: bench }, small[j]];
    assert.equal(placementError(swap, null, bench), reason);
    counts[reason || 'legal'] += 2;
    if (reason) continue;
    // Equal footprints make swaps physically identical.
    assert(reaches(destination, solid, obstacles[i], obstacles[j]), JSON.stringify(items));
    placements += 2;
  }
  byHouse.push({ col: h.col, row: h.row, door, placements });
}
assert.equal(counts.legal, 205886);
assert.equal(runs * 2, counts.legal);
const summary = {
  radius, step: half, sites: small.length, homes: houses.length, counts, traversals: runs,
  endpoints: { spawn: map.spawn, corner: points[corner], approaches: map.hotspots.map(g => g.approach) },
  method: 'Collision-checked bidirectional graph through spawn, house door and corner, outside both activation zones. Direct gate approaches verified separately. Swapped ornaments have equal solids.',
  limitation: 'This is a route existence check. The unit test separately walks 47 obstructed layouts using the runtime navigator.'
};
console.log(JSON.stringify(summary, null, 2));
await mkdir(new URL('./raw/', import.meta.url), { recursive: true });
await writeFile(new URL('./raw/triples.json', import.meta.url), JSON.stringify({ ...summary, byHouse }, null, 2) + '\n');
