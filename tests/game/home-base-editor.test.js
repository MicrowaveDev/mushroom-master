import test from 'node:test';
import assert from 'node:assert/strict';
import original from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { grid } from '../../app/shared/home-base/index.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';
import { plot } from '../../web/src/home-field/base/scene.js';
import { change, reconcile, unlocked } from '../../web/src/home-field/base/state.js';

const lamp = { objectId: 'mushroom_lantern', col: 3, row: 1 };
const house = { objectId: 'mushroom_house', col: 0, row: 0 };
const homeBase = { level: 1, revision: 3, introduced: true, mapVersion: 1, placements: [lamp] };

test('[Req 15-B3] BASE-3: require a readable plot, Thalla and actual field admission', () => {
  const valid = { homeBase, activeCharacterId: 'thalla', homeField: { enabled: true, renderer: 'phaser' } };
  assert.ok(unlocked(valid));
  assert.ok(!unlocked({ ...valid, activeCharacterId: 'kirt' }));
  for (const patch of [{ enabled: false }, { forceFallback: true }, { renderer: 'classic' }]) {
    assert.ok(!unlocked({ ...valid, homeField: { ...valid.homeField, ...patch } }));
  }
  for (const patch of [{ level: 0 }, { mapVersion: 2 }, { placements: [lamp, lamp] }]) {
    assert.ok(!unlocked({ ...valid, homeBase: { ...homeBase, ...patch } }));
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

test('[Req 15-B3] BASE-3: all cell centers round-trip through the editor camera, also after rotation', () => {
  for (const [width, height] of [[348,620],[620,348],[390,844],[1440,900]]) {
    const area = { x: width === 620 ? 60 : 6, y: 30, width: width - (width === 620 ? 86 : 12), height: height - 170 };
    const view = fieldCamera(width, height, area, estateMap(original), plot);
    view.follow(Infinity);
    for (let col = 0; col < grid.cols; col++) for (let row = 0; row < grid.rows; row++) {
      const point = { x: grid.x + (col + 0.5) * grid.w, y: grid.y + (row + 0.5) * grid.h };
      const { x, y } = view.project(point);
      assert.ok(x >= area.x + 22 && x <= area.x + area.width - 22);
      assert.ok(y >= area.y + 22 && y <= area.y + area.height - 22);
      const hit = view.fromClient({ clientX: x, clientY: y }, { width, height, left: 0, top: 0 });
      assert.ok(Math.hypot(hit.x - point.x, hit.y - point.y) < 1e-6);
    }
  }
});
