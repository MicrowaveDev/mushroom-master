import test from 'node:test';
import assert from 'node:assert/strict';
import { contact, radius } from '../../app/shared/home-field/geometry.js';
import {
  availableObjects, blocksHero, grid, isPlotCell, mapVersion, placementError, placementGeometry, validHomeBase, withHomeBase
} from '../../app/shared/home-base/index.js';
import field from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { estateMap } from '../../web/src/home-field/estate.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';

const lamp = { objectId: 'mushroom_lantern', col: 6, row: 1 };
const house = { objectId: 'mushroom_house', col: 7, row: 0 };
const bench = { objectId: 'oyster_bench', col: 9, row: 0 };
const cells = Array.from({ length: 120 }, (_, i) => ({ col: i % 12, row: Math.floor(i / 12) }));
const plots = cells.filter(({ col, row }) => isPlotCell(col, row));
const homes = plots.map(cell => ({ ...house, ...cell })).filter(p => !placementError([p]));

test('[Req 15-B3/B7] the two wings have 72 single-cell sites and 47 house sites', () => {
  assert.deepEqual(availableObjects({ level: 0, placements: [] }), []);
  assert.deepEqual(availableObjects({ level: 1, placements: [] }), [lamp.objectId, house.objectId]);
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp] }), [house.objectId]);
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp, house] }), []);
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp, house], offer: { id: bench.objectId, owned: true } }),
    [bench.objectId]);
  assert.deepEqual(grid, { x: 608, y: 400, cols: 12, rows: 10, w: 144, h: 144 });
  assert.equal(plots.length, 72);
  assert.equal(homes.length, 47);
  for (const { col, row } of cells) {
    const open = row >= 7 || (col >= 6 && row !== 2);
    assert.equal(isPlotCell(col, row), open);
    assert.equal(placementError([{ ...lamp, col, row }]), open ? null : 'outside_grid');
    assert.equal(placementError([{ ...bench, col, row }], null, bench.objectId), open ? null : 'outside_grid');
    const fits = open && col < 11 && row < 9 && row !== 1;
    assert.equal(placementError([{ ...house, col, row }]), fits ? null : 'outside_grid');
  }
  assert.deepEqual(placementGeometry(lamp), {
    collision: { id: lamp.objectId, x: 1472, y: 544, w: 144, h: 144 },
    anchor: { x: 1544, y: 688 }, door: null
  });
});

test('[Req 15-B3/H] every legal pair leaves the gate approaches, return lane and far margins open', () => {
  const map = { collision: Object.freeze([{ id: 'existing', x: 0, y: 0, w: 1, h: 1 }]) };
  let valid = 0;
  assert.equal(radius, 28);
  const lane = [
    { x: 605, y: 1330 }, { x: 1400, y: 1330 }, { x: 1400, y: 760 },
    ...field.hotspots.flatMap(gate => [field.spawn, gate.approach]), field.spawn,
    { x: 2408, y: 760 }, { x: 2408, y: 1912 }, { x: 480, y: 1912 }
  ];
  for (const building of homes) {
    const { col, row } = building;
    const { anchor, door } = placementGeometry(building);
    assert.deepEqual(anchor, { x: 608 + 144 * (col + 1), y: 400 + 144 * (row + 2) });
    assert.deepEqual(door, { x: anchor.x, y: anchor.y + 72 });
    for (const cell of plots) {
      const pair = [building, { ...lamp, ...cell }];
      const dx = cell.col - col;
      const dy = cell.row - row;
      const expected = dx < 0 || dx > 1 || dy < 0 || dy > 2 ? null : dy === 2 ? 'blocked_path' : 'overlap';
      assert.equal(placementError(pair), expected);
      assert.equal(placementError([...pair].reverse()), expected);
      if (expected) continue;
      valid++;
      const placed = withHomeBase(map, pair);
      assert.equal(placed.collision.length, 3);
      assert.deepEqual(placed.collision[0], map.collision[0]);
      for (const wall of placed.collision) {
        for (let i = 1; i < lane.length; i++) assert.equal(contact(lane[i - 1], lane[i], wall), Infinity);
        assert.equal(contact({ x: door.x, y: anchor.y + 29 }, door, wall), Infinity);
      }
    }
  }
  assert.equal(valid, 3134);
  const lower = { ...house, col: 6, row: 3 };
  for (const col of [6, 7]) {
    const blocked = [lamp, { ...bench, col, row: 5 }, lower];
    assert.equal(placementError(blocked, null, bench.objectId), 'blocked_path');
    assert.equal(placementError(blocked.reverse(), null, bench.objectId), 'blocked_path');
  }
});

test('[Req 15-B2/H] walk to every door with two decorations and return via the corner to each gate', () => {
  for (const building of homes) {
    const { col, row } = building;
    // Obstruct the sides of the doorstep wherever possible, forcing a detour.
    const spareRow = row === 0 ? 9 : 0;
    const items = [building,
      { ...lamp, ...(isPlotCell(col - 1, row + 2) ? { col: col - 1, row: row + 2 } : { col: 6, row: spareRow }) },
      { ...bench, ...(isPlotCell(col + 2, row + 2) ? { col: col + 2, row: row + 2 } : { col: 7, row: spareRow }) }
    ];
    assert.equal(placementError(items, null, bench.objectId), null);
    const map = withHomeBase(estateMap(field), items);
    const entries = [];
    const walk = createWalk(map, () => 'thalla', (event, data) => {
      if (event === 'field-entry') entries.push(data.gate);
    });
    function reach(p) {
      walk.move(p);
      walk.update(Infinity);
      assert.deepEqual({ x: walk.foot.x, y: walk.foot.y }, { x: p.x, y: p.y }, JSON.stringify(items));
    }
    reach(placementGeometry(building).door);
    reach({ x: 2408, y: 1912 });
    reach(field.spawn);
    assert.deepEqual(entries, []);
    for (const gate of map.hotspots) {
      reach(gate.approach);
      reach(field.spawn);
    }
    assert.deepEqual(entries, map.hotspots.map(g => g.id));
  }
});

test('[Req 15-B3/H] expanded solids reject placement on the hero including exact contact', () => {
  const hero = { x: 1444, y: 716 };
  assert.equal(placementError([lamp], hero), 'hero');
  assert.equal(blocksHero([lamp], hero), true);
  assert.equal(blocksHero([lamp], { ...hero, y: 717 }), false);
  assert.equal(placementError([lamp], { x: 896, y: 760 }), null);
});

test('[Req 15-B6] unknown schemas and invalid placements cannot be loaded as valid saves', () => {
  const state = { mapVersion: 2, revision: 1, level: 1, introduced: true, placements: [lamp] };
  assert.equal(mapVersion, 2);
  assert.ok(validHomeBase(state));
  for (const patch of [{ mapVersion: 1 }, { mapVersion: 3 }, { level: 2 }, { introduced: false }, { revision: -1 }, { placements: null }]) {
    assert.equal(validHomeBase({ ...state, ...patch }), false);
  }
  assert.equal(placementError([lamp, lamp]), 'duplicate');
  assert.equal(placementError([lamp, house, lamp]), 'invalid_list');
  for (const objectId of ['constructor', '__proto__', ['mushroom_house'], 'oyster_bench']) {
    assert.equal(placementError([{ ...lamp, objectId }]), 'invalid_object');
  }
  for (const patch of [{ row: 1 }, { col: 2 }, { col: '6' }, { row: -1 }, { col: NaN }, { col: 11 }, { row: 9 }]) {
    assert.equal(placementError([{ ...house, ...patch }]), 'outside_grid');
  }
});
