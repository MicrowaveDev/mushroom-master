import test from 'node:test';
import assert from 'node:assert/strict';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import registry from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import { validateAll, validateTileConnectors } from '../../app/shared/home-field/home-field-validator.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';

test('[Req 15-H] a fractional final step cannot spin in the foreground band', () => {
  const view = fieldCamera(390, 844, { x: 14, y: 60, width: 362, height: 643 }, map);
  const walk = createWalk(map, () => 'thalla', () => {});
  const goal = view.invert({ x: 195, y: 512 });
  walk.move(goal);
  for (let i = 0; i < 100 && walk.target; i++) {
    let calls = 0;
    walk.update(8.001, {
      walkBand(y, dy) {
        assert.ok(++calls < 100, 'stalled movement budget');
        return view.walkBand(y, dy);
      }
    });
  }
  assert.equal(walk.target, null);
  assert.equal(walk.foot.y, goal.y);
});

test('[Req 15-H/Q3] estate preserves pilot gates, opens the approach and keeps grass connectors', () => {
  const estate = estateMap(map);
  assert.equal(map.walkBounds.w, 832);
  assert.deepEqual(estate.hotspots, map.hotspots);
  assert.equal(estate.layers.find(l => l.id === 'terrain').tiles.length, 32);
  assert.deepEqual(validateAll(registry, estate).errors, []);
  assert.deepEqual(validateTileConnectors(registry, estate).errors, []);
  const entries = [];
  const walk = createWalk(estate, () => 'thalla', (event, data) => {
    if (event === 'field-entry') entries.push(data.gate);
  });
  for (const x of [1464, 1662, 1794, 1992, 896]) {
    const point = { x, y: 704 };
    walk.move(point);
    walk.update(Infinity);
    assert.deepEqual({ x: walk.foot.x, y: walk.foot.y }, point);
  }
  assert.deepEqual(entries, []);
  for (let i = 1; i <= 2; i++) {
    walk.targetGate({ gate: 'arena', requestId: walk.nextId });
    walk.update(Infinity);
    walk.update(500);
    assert.equal(entries.length, i);
    walk.move(map.spawn);
    walk.update(Infinity);
  }
  assert.deepEqual(entries, ['arena', 'arena']);
});

test('[Req 15-B2] horizontal tracking is reversible and shares the pointer projection', () => {
  const estate = estateMap(map);
  for (const [width, height, area] of [
    [390, 844, { x: 14, y: 60, width: 362, height: 643 }],
    [1440, 900, { x: 32, y: 78, width: 1376, height: 663 }],
    [844, 390, { x: 48, y: 60, width: 774, height: 245 }]
  ]) {
    const view = fieldCamera(width, height, area, estate);
    const original = fieldCamera(width, height, area, map);
    const rect = { left: 3, top: 4, width: width / 2, height: height / 2 };
    for (const x of [896, 1180, 1290, 1464, 1794, 1992, 1464, 1290, 1180, 896]) {
      view.follow(x);
      if (x <= 1180) assert.deepEqual(view.origin, original.origin);
      assert.equal(view.zoom, original.zoom);
      const screen = view.project({ x, y: 704 });
      assert.equal(screen.y, original.project({ x, y: 704 }).y);
      assert.ok(screen.x >= 34 && screen.x <= width - 34);
      const point = view.fromClient({ clientX: 3 + screen.x / 2, clientY: 4 + screen.y / 2 }, rect);
      assert.ok(Math.hypot(point.x - x, point.y - 704) < 1e-8);
      if (width === 1440) assert.ok(view.project({ x: 2048, y: 704 }).x >= width - 1e-8);
    }
  }
});
