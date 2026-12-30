import test from 'node:test';
import assert from 'node:assert/strict';
import { grid, isPlotCell, placementError, withHomeBase } from '../../app/shared/home-base/index.js';
import field from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import assets from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import { validateAll, validateTileConnectors } from '../../app/shared/home-field/home-field-validator.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { forestEdge } from '../../web/src/home-field/forest-edge.js';
import { rootsMap } from '../../web/src/home-field/rootsMap.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { route, firstHit } from '../../web/src/home-field/navigation/routes.js';
import { contact } from '../../app/shared/home-field/geometry.js';

const spawn = { x: 896, y: 760 };
const mushroom = { x: 1080, y: 760 };
const plots = [];
for (let row = 0; row < grid.rows; row++) {
  for (let col = 0; col < grid.cols; col++) {
    if (isPlotCell(col, row)) plots.push({ col, row });
  }
}
const layouts = [];
for (const house of [null, ...plots.map(p => ({ ...p, objectId: 'mushroom_house' }))]) {
  for (const lamp of [null, ...plots.map(p => ({ ...p, objectId: 'mushroom_lantern' }))]) {
    const items = [house, lamp].filter(Boolean);
    if (!placementError(items)) layouts.push(items);
  }
}

function controller(map, ms = Infinity, view) {
  const events = [];
  const walk = createWalk(map, () => 'thalla', (type, data) => {
    if (type === 'field-entry') events.push(data.gate);
    if (type === 'field-cancel' && data.reason === 'collision') events.push('collision');
  });
  function settle() {
    for (let i = 0; i < 3000 && walk.target; i++) walk.update(ms, view);
    assert.equal(walk.target, null);
  }
  function reach(p) {
    walk.move(p);
    settle();
    assert.deepEqual({ x: walk.foot.x, y: walk.foot.y }, p);
  }
  return { walk, events, reach, settle };
}

for (const [name, source] of [
  ['clearing', field], ['estate', estateMap(field)], ['Forest Edge', forestEdge(estateMap(field))]
]) {
  const original = structuredClone(source);
  const map = rootsMap(source);
  const expanded = !!source.camera.followFrom;
  const shore = expanded ? { x: 2524, y: 1120 } : { x: 1284, y: 760 };
  const right = expanded ? 2552 : 1312;
  const bottom = expanded ? 1912 : 928;

  test(`[Req 15-B/B2/B3/Q3] G2 ${name} preserves the original and projects the dry margins`, () => {
    assert.deepEqual(source, original);
    assert.equal(map.roots, true);
    assert.deepEqual(map.hotspots, source.hotspots);
    assert.deepEqual(validateAll(assets, map).errors, []);
    assert.deepEqual(validateTileConnectors(assets, map).errors, []);
    assert.equal(map.walkBounds.x + map.walkBounds.w, right);
    assert.equal(map.walkBounds.y + map.walkBounds.h, bottom);
    assert.equal(map.collision.find(c => c.id === 'rightMushrooms').x, right + 32);
    assert.ok(map.world.width >= right + 256);
    assert.equal(firstHit(map, { x: 480, y: bottom }, { x: right, y: bottom }), Infinity);
    for (const [width, height, room] of [[320,568,360], [348,620,390], [390,844,643], [568,320,120], [1440,900,663]]) {
      const area = { x: 10, y: 60, width: width - 20, height: room };
      const view = fieldCamera(width, height, area, map);
      for (const p of [spawn, mushroom, shore, { x: right, y: bottom }, spawn]) {
        view.follow(p.x, p.y);
        const q = view.project(p);
        assert.ok(q.x >= area.x && q.x <= area.x + area.width);
        assert.ok(q.y >= area.y && q.y <= area.y + area.height);
        assert.ok(view.walkBand(p.y, 1).scale > 0);
        const hit = view.invert(q);
        assert.ok(Math.hypot(hit.x - p.x, hit.y - p.y) < 1e-7);
      }
    }
  });

  test(`[Req 15-B2/B3/G/H/I] G2 ${name} round trips to mushroom and shore in every free-stock layout`, () => {
    assert.equal(plots.length, 72);
    assert.equal(layouts.length, 3254);
    for (const items of expanded ? layouts : [[]]) {
      const placed = withHomeBase(map, items);
      const { reach, events } = controller(placed);
      for (const goal of [mushroom, shore, spawn, shore, mushroom, spawn]) {
        reach(goal);
      }
      assert.deepEqual(events, [], JSON.stringify(items));
    }
  });

  test(`[Req 15-G/H/I] G2 ${name} avoids incidental crossings and accepts intentional entries`, () => {
    const view = fieldCamera(390, 844, { x: 14, y: 60, width: 362, height: 643 }, map);
    for (const ms of [16, Infinity]) {
      const { walk, events, reach, settle } = controller(map, ms, view);
      walk.move(mushroom);
      walk.update(80, view);
      walk.cancel('controls');
      assert.equal(walk.target, null);
      assert.ok(walk.foot.x > spawn.x && walk.foot.x < mushroom.x);
      reach(shore);
      reach(spawn);
      for (const { id, approach, rect } of map.hotspots) {
        const restored = controller(map, ms, view);
        Object.assign(restored.walk.foot, approach);
        restored.reach(shore);
        assert.deepEqual(restored.events, []);
        const a = { x: rect.x - 8, y: rect.y + rect.h - 4 };
        const b = { x: rect.x + 12, y: rect.y + rect.h + 4 };
        assert.ok(contact(a, b, rect, 0) <= 1);
        reach(a);
        let from = a;
        for (const next of route(map, a, b)) {
          assert.equal(contact(from, next, rect, 0), Infinity);
          from = next;
        }
        reach(b);
        reach(spawn);
        assert.deepEqual(events, []);
        reach(approach);
        walk.targetGate({ gate: id, requestId: walk.nextId, pressed: true });
        settle();
        reach(spawn);
        walk.targetGate({ gate: id, requestId: walk.nextId, pressed: true });
        settle();
        reach({ x: approach.x, y: spawn.y });
        walk.steer(0, -1);
        settle();
        assert.deepEqual(events, [id, id, id, id, 'collision']);
        events.length = 0;
        reach(spawn);
      }
    }
  });
}
