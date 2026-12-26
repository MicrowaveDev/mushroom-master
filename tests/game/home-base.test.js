import { benchId, expandedIds, fence, moss, openings, yard } from './home-base-yard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { contact, radius } from '../../app/shared/home-field/geometry.js';
import {
  availableObjects, blocksHero, catalog, grid, isPlotCell, mapVersion, placementError, placementGeometry, validHomeBase, withHomeBase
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
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp, house], owned: [bench.objectId] }),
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

test('[Req 15-B3/B6/B7] the catalog and a preview cannot grant stock or a saved layout', () => {
  const state = { level: 1, revision: 1, mapVersion: 2, introduced: true, placements: [] };
  const free = [lamp.objectId, house.objectId];
  const offer = { id: benchId, owned: true };
  assert.ok(catalog[moss]);
  assert.ok(validHomeBase(state));
  for (const owned of [null, undefined, {}, moss, [moss, moss], ['constructor'], ['unknown'], [lamp.objectId]]) {
    assert.equal(validHomeBase({ ...state, owned }), false);
  }
  assert.deepEqual(availableObjects({ ...state, owned: null }), []);
  assert.deepEqual(availableObjects({ ...state, offer }), free);
  assert.deepEqual(availableObjects({ ...state, owned: [moss, benchId] }), [...free, moss, benchId]);
  assert.deepEqual(availableObjects({ ...state, placements: yard, owned: [moss, benchId] }), []);
  assert.equal(validHomeBase({ ...state, offer, placements: [bench] }), false);
  assert.equal(validHomeBase({ ...state, owned: [benchId], placements: yard }), false);
  assert.ok(validHomeBase({ ...state, owned: [benchId, moss], placements: yard }));
});

test('[Req 15-B2/B3] occupied moss admits a foot but never a second object', () => {
  const mat = yard.at(-1);
  const { collision: rect } = placementGeometry(mat);
  const foot = { x: rect.x + 72, y: rect.y + 72 };
  const owned = [benchId, moss];
  assert.equal(placementError(yard, foot, owned), null);
  assert.equal(blocksHero(yard, foot), false);
  assert.equal(placementError([mat, { ...mat, objectId: benchId }], null, owned), 'overlap');
  assert.equal(placementError([mat, mat], null, owned), 'duplicate');
  assert.equal(placementError([yard[0], { ...mat, row: 5 }], null, owned), 'blocked_path');
  assert.deepEqual(withHomeBase({ collision: [] }, yard).collision.map(r => r.id), [house.objectId, lamp.objectId, benchId]);
});

test('[Req 15-B2/B3/H] reject a sealed yard, walk the four reopened approaches and through the moss', () => {
  assert.equal(radius, 28);
  assert.equal(placementError(fence, null, expandedIds), 'blocked_path');
  assert.equal(placementError(fence.toReversed(), null, expandedIds), 'blocked_path');
  const door = placementGeometry(fence[0]).door;
  const { anchor } = placementGeometry(yard.at(-1));
  const mat = { ...anchor, y: anchor.y - 32 };
  const corner = { x: 2408, y: 1912 };
  const route = [door, corner, door, field.spawn, ...field.hotspots.flatMap(g => [g.approach, field.spawn])];
  for (const items of [fence, ...openings, yard, [...fence.slice(0, -1), yard.at(-1)]]) {
    const events = [];
    const map = withHomeBase(estateMap(field), items);
    const walk = createWalk(map, () => 'thalla', (event, data) => {
      if (event === 'field-entry') events.push(data.gate);
      if (event === 'field-cancel' && data.reason !== 'redirect') events.push(data.reason);
    });
    function reach(target) {
      walk.move(target);
      for (let i = 0; walk.target && i < 3000; i++) walk.update(16);
      assert.equal(walk.target, null);
      return { x: walk.foot.x, y: walk.foot.y };
    }
    if (items === fence) {
      assert.notDeepEqual(reach(door), door);
      assert.deepEqual(events, ['collision']);
      continue;
    }
    assert.equal(placementError(items, null, [...expandedIds, moss]), null);
    const path = items.at(-1).objectId === moss ? [mat, door, mat, ...route] : route;
    for (const p of path) assert.deepEqual(reach(p), { x: p.x, y: p.y }, JSON.stringify(items));
    assert.deepEqual(events, map.hotspots.map(g => g.id));
  }
});

test('[Req 15-B2/B3] do not trap Thalla against the north edge when the door itself is accessible', () => {
  const foot = { x: 1832, y: 472 };
  const top = { ...house, col: 6, row: 0 };
  const light = { ...lamp, col: 9, row: 0 };
  const seat = { ...bench, col: 8, row: 1 };
  const closed = [top, light, seat];
  const side = [top, { ...light, col: 10 }, seat];
  const owned = [benchId, moss];
  assert.equal(placementError(closed, null, owned), null);
  assert.equal(placementError(closed, foot, owned), 'trapped');
  assert.equal(blocksHero(closed, foot), true);
  const door = placementGeometry(top).door;
  for (const items of [[top, light], side, [...side, { ...light, objectId: moss }]]) {
    assert.equal(placementError(items, foot, owned), null);
    assert.equal(blocksHero(items, foot), false);
    assert.equal(placementError(items, door, owned), null);
    for (const goal of [door, field.spawn, { x: 2408, y: 1912 }, ...field.hotspots.map(g => g.approach)]) {
      const walk = createWalk(withHomeBase(estateMap(field), items), () => 'thalla', () => {});
      Object.assign(walk.foot, foot);
      walk.move(goal);
      walk.update(Infinity);
      assert.deepEqual({ x: walk.foot.x, y: walk.foot.y }, { x: goal.x, y: goal.y });
    }
  }
});
