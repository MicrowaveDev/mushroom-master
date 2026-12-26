import test from 'node:test';
import assert from 'node:assert/strict';
import field from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import registry from '../../app/shared/home-field/home-field-assets.json' with { type: 'json' };
import { validateAll } from '../../app/shared/home-field/home-field-validator.js';
import { placementGeometry, withHomeBase } from '../../app/shared/home-base/index.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { forestEdge } from '../../web/src/home-field/forest-edge.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { firstHit, route } from '../../web/src/home-field/navigation/routes.js';
import { yard } from './home-base-yard.js';

const map = withHomeBase(forestEdge(estateMap(field)), yard);
const corner = { x: 2408, y: 1912 };
const zones = map.hotspots.map(h => h.approach);

test('[Req 15-B2/H] Forest Edge leaves the original gates intact and connects yard A to both thresholds', () => {
  assert.deepEqual(validateAll(registry, map).errors, []);
  assert.deepEqual(estateMap(field).hotspots, field.hotspots);
  assert.equal(estateMap(field).trails, undefined);
  const lamp = placementGeometry(yard.find(item => item.objectId === 'mushroom_lantern')).anchor;
  assert.deepEqual(map.trails.yard.at(-1).slice(-2), [lamp.x, lamp.y]);
  for (const point of zones) assert.deepEqual(route(map, map.spawn, point), [point]);
  const door = placementGeometry(yard.find(item => item.objectId === 'mushroom_house')).door;
  for (const goal of [map.spawn, ...zones, door]) {
    for (const [from, to] of [[corner, goal], [goal, corner]]) {
      const steps = route(map, from, to);
      assert.deepEqual(steps.at(-1), to);
      let p = from;
      for (const next of steps) {
        assert.ok(firstHit(map, p, next) > 1);
        p = next;
      }
    }
  }
});

test('[Req 15-B2] Forest Edge projection stays monotone with short insets, panning and editor geometry', () => {
  for (const [width, height, room] of [[568,320,120], [568,320,138], [480,320,194], [348,620,390],
    [390,844,643], [844,390,248], [1280,800,575], [1440,900,663]]) {
    const area = { x: 10, y: 100, width: width - 20, height: room };
    const view = fieldCamera(width, height, area, map);
    assert.ok(view.project(map.spawn).y - view.project({ x: 1160, y: map.camera.gates.near }).y > 25);
    for (const pos of [map.spawn, corner, map.spawn]) {
      view.follow(pos.x, pos.y);
      let previous = -Infinity;
      for (const y of [324, 400, 404, 555.9, 556, 556.1, 616, 759, 760, 761, 1200, 1912]) {
        const p = { x: pos.x, y };
        const screen = view.project(p);
        assert.ok(screen.y > previous && view.walkBand(y, 1).scale > 0);
        const hit = view.fromClient({ clientX: screen.x / 2 + 5, clientY: screen.y / 2 + 7 },
          { left: 5, top: 7, width: width / 2, height: height / 2 });
        assert.ok(Math.hypot(hit.x - p.x, hit.y - p.y) < 1e-7);
        previous = screen.y;
      }
    }
    const edit = fieldCamera(width, height, area, map, { x: 1472, y: 1120, width: 1728, height: 1440 });
    for (const y of [400, 556, 688, 760, 1120]) assert.equal(edit.worldY(y), y);
  }
});

test('[Req 15-G/H/I] tap again on a threshold, detour past the bush, cross by keyboard once', () => {
  for (const ms of [16, Infinity]) {
    const entries = [];
    const view = fieldCamera(390, 844, { x: 14, y: 60, width: 362, height: 643 }, map);
    const walk = createWalk(map, () => 'thalla', (event, data) => {
      if (event === 'field-entry') entries.push(data.gate);
    });
    function settle() {
      for (let i = 0; i < 1000 && walk.target; i++) walk.update(ms, view);
      assert.equal(walk.target, null);
    }
    for (const { id, approach } of map.hotspots) {
      for (let i = 1; i <= 3; i++) {
        const intent = { gate: id, requestId: walk.nextId };
        walk.targetGate(intent);
        settle();
        walk.targetGate(intent);
        settle();
        assert.equal(entries.length, i);
        assert.equal(entries.at(-1), id);
        assert.equal(walk.foot.y, approach.y);
      }
      entries.length = 0;
      walk.move(map.spawn);
      settle();
    }
    const fork = { x: 810, y: 673 };
    const east = { x: 1300, y: 760 };
    assert.ok(route(map, fork, east).length > 1);
    for (const p of [fork, east, { x: 1160, y: 760 }]) {
      walk.move(p);
      settle();
      assert.equal(walk.foot.x, p.x);
      assert.equal(walk.foot.y, p.y);
    }
    walk.steer(0, -1);
    settle();
    assert.ok(walk.foot.y > 746 && walk.foot.y < 747);
    assert.deepEqual(entries, []);
    walk.move({ x: 606, y: 760 });
    settle();
    walk.steer(0, -1);
    settle();
    assert.deepEqual(entries, ['journey']);
  }
});
