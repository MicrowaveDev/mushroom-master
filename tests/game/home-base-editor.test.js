import { benchId, expandedIds, fence, moss, openings, yard } from './home-base-yard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import original from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { grid, mapVersion } from '../../app/shared/home-base/index.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';
import { plot } from '../../web/src/home-field/base/scene.js';
import { BaseEditor, adjacentCell, cells } from '../../web/src/home-field/base/BaseEditor.js';
import { change, reconcile, unlocked } from '../../web/src/home-field/base/state.js';

const lamp = { objectId: 'mushroom_lantern', col: 9, row: 1 };
const house = { objectId: 'mushroom_house', col: 6, row: 0 };
const homeBase = { level: 1, revision: 3, introduced: true, mapVersion, placements: [lamp] };

test('[Req 15-B3] BASE-3: require a readable plot, Thalla and actual field admission', () => {
  const pilot = bootstrap => unlocked(bootstrap, { pilot: true });
  const valid = { homeBase, characters: [{ id: 'thalla' }, { id: 'kirt' }], activeCharacterId: 'thalla', homeField: { enabled: true, renderer: 'phaser' } };
  assert.ok(pilot(valid));
  assert.ok(!unlocked(valid));
  assert.ok(!pilot({ ...valid, activeCharacterId: 'kirt' }));
  for (const patch of [{ enabled: false }, { forceFallback: true }, { renderer: 'classic' }]) {
    assert.ok(!pilot({ ...valid, homeField: { ...valid.homeField, ...patch } }));
  }
  for (const patch of [{ level: 0 }, { mapVersion: 1 }, { mapVersion: mapVersion + 1 }, { placements: [lamp, lamp] }]) {
    assert.ok(!pilot({ ...valid, homeBase: { ...homeBase, ...patch } }));
  }
});

test('[Req 15-B3] BASE-3: compare every placement by value, independent of order and revision', () => {
  const sent = change(homeBase, [lamp, house]);
  assert.equal(reconcile(sent, { ...homeBase, placements: [house, { ...lamp }], revision: 5 }), 'saved');
  assert.equal(reconcile(sent, homeBase), 'retry');
  assert.equal(reconcile(sent, { ...homeBase, placements: [house, { ...lamp, row: 0 }], revision: 4 }), 'conflict');
  assert.equal(reconcile(sent, null), 'closed');
  const unseen = { ...homeBase, introduced: false, placements: [] };
  assert.equal(reconcile(change(unseen, [], true), unseen), 'retry');
});

test('[Req 15-B3] arrow keys cross the path and reach every cell without wrapping or targeting the clearing', () => {
  assert.equal(cells.length, 72);
  assert.deepEqual(cells[0], { col: 6, row: 0 });
  assert.deepEqual(cells.at(-1), { col: 11, row: 9 });
  assert.equal(adjacentCell(6, 'ArrowDown'), 12);
  assert.equal(adjacentCell(12, 'ArrowUp'), 6);
  assert.equal(adjacentCell(5, 'ArrowRight'), 5);
  assert.equal(adjacentCell(36, 'ArrowUp'), 36);
  const seen = new Set([0]);
  for (const index of seen) {
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      const next = adjacentCell(index, key);
      const { col, row } = cells[next];
      assert.ok(row !== 2 && (row >= 7 || col >= 6));
      assert.equal(col === cells[index].col || row === cells[index].row, true);
      seen.add(next);
    }
  }
  assert.equal(seen.size, 72);
});

test('[Req 15-B3] pan every square into safe reach and round-trip through the editor camera after rotation', () => {
  for (const [width, height] of [[348,620],[620,348],[390,844],[1440,900]]) {
    const area = { x: width === 620 ? 60 : 6, y: 30, width: width - (width === 620 ? 86 : 12), height: height - 170 };
    const view = fieldCamera(width, height, area, estateMap(original), plot);
    const half = view.zoom * grid.w / 2;
    assert.ok(half >= 22);
    for (const { col, row } of cells) {
      const point = { x: grid.x + (col + 0.5) * grid.w, y: grid.y + (row + 0.5) * grid.h };
      const before = view.project(point);
      view.pan(area.x + area.width / 2 - before.x, area.y + area.height / 2 - before.y);
      const { x, y } = view.project(point);
      assert.ok(x >= area.x + half - 1e-6 && x <= area.x + area.width - half + 1e-6);
      assert.ok(y >= area.y + half - 1e-6 && y <= area.y + area.height - half + 1e-6);
      const corner = view.project({ x: point.x + grid.w / 2, y: point.y + grid.h / 2 });
      assert.ok(Math.abs((corner.x - x) - (corner.y - y)) < 1e-6);
      const hit = view.fromClient({ clientX: x, clientY: y }, { width, height, left: 0, top: 0 });
      assert.ok(Math.hypot(hit.x - point.x, hit.y - point.y) < 1e-6);
    }
  }
});

test('[Req 15-B3/B7] editor marks a sealed approach invalid and permits opening it without a grant', () => {
  function check(placements, owned, target, offer) {
    const vm = { base: { placements, owned }, remaining: placements, target, selected: target.objectId,
      aiming: true, field: { foot: () => original.spawn }, shop: offer && { offer } };
    const compute = key => BaseEditor.computed[key].call(vm);
    for (const key of ['trying', 'previewIds', 'proposal']) vm[key] = compute(key);
    const i = cells.findIndex(c => c.row === target.row && c.col === target.col);
    assert.equal(compute('available')[i], !compute('problem'));
    return compute('problem');
  }
  for (const [i, opened] of openings.entries()) {
    const rest = fence.filter(p => p !== fence[i + 1]);
    assert.equal(check(rest, expandedIds, fence[i + 1]), 'blocked_path');
    assert.equal(check(rest, expandedIds, opened[i + 1]), null);
  }
  assert.equal(check(yard.slice(0, 3), [benchId], yard[3]), 'invalid_list');
  assert.equal(check(yard.slice(0, 3), [benchId, moss], yard[3]), null);
  assert.equal(check([yard[0], yard[3]], [moss], yard[2], { id: benchId, owned: false }), null);
});
