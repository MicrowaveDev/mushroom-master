import test from 'node:test';
import assert from 'node:assert/strict';
import { contact, radius } from '../../app/shared/home-field/geometry.js';
import {
  availableObjects, blocksHero, grid, placementError, placementGeometry, validHomeBase, withHomeBase
} from '../../app/shared/home-base/index.js';

const lamp = { objectId: 'mushroom_lantern', col: 0, row: 1 };
const house = { objectId: 'mushroom_house', col: 1, row: 0 };

test('BASE-2: stock and geometry use one unique key per unlocked object', () => {
  assert.deepEqual(availableObjects({ level: 0, placements: [] }), []);
  assert.deepEqual(availableObjects({ level: 1, placements: [] }), [lamp.objectId, house.objectId]);
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp] }), [house.objectId]);
  assert.deepEqual(availableObjects({ level: 1, placements: [lamp, house] }), []);
  assert.deepEqual(grid, { x: 1464, y: 400, cols: 4, rows: 2, w: 132, h: 96 });
  assert.deepEqual(placementGeometry(lamp), {
    collision: { id: lamp.objectId, x: 1464, y: 496, w: 132, h: 96 },
    anchor: { x: 1530, y: 592 }, door: null
  });
});

test('BASE-2: only four pairs fit and all leave the return lane and door clear', () => {
  const map = { collision: Object.freeze([{ id: 'existing', x: 0, y: 0, w: 1, h: 1 }]) };
  let valid = 0;
  assert.equal(radius, 28);
  for (const col of [0, 1]) {
    const building = { ...house, col };
    const { anchor, door } = placementGeometry(building);
    assert.deepEqual(anchor, { x: col ? 1794 : 1662, y: 592 });
    assert.deepEqual(door, { x: anchor.x, y: 672 });
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 2; y++) {
        const pair = [building, { ...lamp, col: x, row: y }];
        const expected = x === (col ? 0 : 3) ? null : 'overlap';
        assert.equal(placementError(pair), expected);
        assert.equal(placementError([...pair].reverse()), expected);
        if (expected) continue;
        valid++;
        const placed = withHomeBase(map, pair);
        assert.equal(placed.collision.length, 3);
        assert.deepEqual(placed.collision[0], map.collision[0]);
        for (const wall of placed.collision) {
          assert.equal(contact({ x: 896, y: 640 }, { x: 1992, y: 640 }, wall), Infinity);
          assert.equal(contact({ x: door.x, y: 704 }, door, wall), Infinity);
        }
      }
    }
  }
  assert.equal(valid, 4);
});

test('BASE-2: expanded solids reject placement on the hero including exact contact', () => {
  const hero = { x: 1436, y: 620 };
  assert.equal(placementError([lamp], hero), 'hero');
  assert.equal(blocksHero([lamp], hero), true);
  assert.equal(blocksHero([lamp], { ...hero, y: 621 }), false);
  assert.equal(placementError([lamp], { x: 896, y: 760 }), null);
});

test('BASE-2: unknown schemas and invalid placements cannot be loaded as valid saves', () => {
  const state = { mapVersion: 1, revision: 1, level: 1, introduced: true, placements: [lamp] };
  assert.ok(validHomeBase(state));
  for (const patch of [{ mapVersion: 2 }, { level: 2 }, { introduced: false }, { revision: -1 }, { placements: null }]) {
    assert.equal(validHomeBase({ ...state, ...patch }), false);
  }
  assert.equal(placementError([lamp, lamp]), 'duplicate');
  assert.equal(placementError([lamp, house, lamp]), 'invalid_list');
  for (const objectId of ['constructor', '__proto__', ['mushroom_house'], 'oyster_bench']) {
    assert.equal(placementError([{ ...lamp, objectId }]), 'invalid_object');
  }
  for (const patch of [{ row: 1 }, { col: 2 }, { col: '0' }, { row: -1 }, { col: NaN }]) {
    assert.equal(placementError([{ ...house, ...patch }]), 'outside_grid');
  }
});
