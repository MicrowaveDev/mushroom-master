import test from 'node:test';
import assert from 'node:assert/strict';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { validateMap } from '../../app/shared/home-field/home-field-validator.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { route, firstHit } from '../../web/src/home-field/navigation/routes.js';
import { fieldCamera } from '../../web/src/home-field/camera.js';

function setup() {
  const log = [];
  let hero = 'thalla';
  const walk = createWalk(map, () => hero, (name, data) => log.push({ name, ...data }));
  return { walk, log, change() { hero = null; } };
}

test('[Req 15-G] validator rejects displaced base, offset trigger, blocked or missing approach', () => {
  for (const mutate of [
    m => m.collision.find(c => c.id === 'arena').x++,
    m => m.hotspots[0].rect.x++,
    m => m.collision.push({ x: 1020, y: 640, w: 40, h: 40 }),
    m => delete m.hotspots[1].approach
  ]) {
    const m = structuredClone(map);
    mutate(m);
    assert.ok(validateMap(m).errors.some(e => e.code === 'hotspot.approach'));
  }
});

test('[Req 15-H] smooth grid detour around bottom bush and swept collision on a long frame', () => {
  const { walk, log } = setup();
  const a = { x: 700, y: 880 };
  const b = { x: 1100, y: 880 };
  const points = route(map, a, b);
  assert.ok(points.length > 1);
  let previous = a;
  for (const p of points) {
    assert.equal(firstHit(map, previous, p), Infinity);
    previous = p;
  }
  walk.move(a);
  walk.update(2000);
  walk.move(b);
  walk.update(5000);
  assert.equal(walk.foot.x, b.x);
  walk.steer(-1, 0);
  walk.update(4000);
  assert.equal(walk.target, null);
  assert.equal(walk.foot.facing, 'left');
  assert.ok(walk.foot.x > 1030 && walk.foot.x < 1031);
  assert.equal(log.at(-1).reason, 'collision');
});

test('[Req 15-G] redirect, stale ID, hero change, dwell, exit, reentry and disposal', () => {
  const { walk, log, change } = setup();
  const gate = requestId => walk.targetGate({ gate: 'arena', requestId });
  gate(1);
  walk.update(300);
  gate(2);
  change();
  walk.update(3000);
  gate(1);
  walk.update(3000);
  assert.deepEqual(log.map(e => e.reason), ['redirect', 'hero-change']);
  gate(3);
  walk.update(3000);
  gate(4);
  walk.update(3000);
  walk.move(map.spawn);
  walk.update(3000);
  gate(6);
  walk.update(3000);
  assert.deepEqual(log.filter(e => e.name === 'field-entry').map(e => [e.requestId, e.heroId]), [[3, null], [6, null]]);
  gate(7);
  walk.cancel('dispose');
  walk.update(5000);
  assert.equal(log.at(-1).reason, 'dispose');
});

test('[Req 15-G] diagonal corner crossing emits one entry independent of frame interval', () => {
  for (const ms of [8, 16, 33, 1000]) {
    const { walk, log } = setup();
    walk.move({ x: 1091, y: 565 });
    walk.update(3000);
    walk.move({ x: 1131, y: 605 });
    for (let elapsed = 0; elapsed < 1000; elapsed += ms) walk.update(ms);
    const entries = log.filter(event => event.name === 'field-entry');
    assert.deepEqual(entries, [{ name: 'field-entry', gate: 'arena', heroId: 'thalla', requestId: 2 }]);
  }
});

test('[Req 15-G] projected pace survives camera bends, frame rate and instant travel', () => {
  for (const [width,height] of [[360,635],[1388,710]]) {
    const view = fieldCamera(width,height,{x:0,y:0,width,height},map);
    for (const fps of [30,60,120]) {
      for (const dir of [-1,1]) {
        const { walk } = setup();
        walk.foot.y -= dir * 2;
        const start = view.project(walk.foot);
        walk.steer(0,dir);
        for (let i=0; i<fps/3; i++) walk.update(1000/fps,view);
        const travel = (view.project(walk.foot).y - start.y) * dir;
        assert.ok(Math.abs(travel - 80*view.zoom) < 1e-6);
      }
    }
    const { walk, log } = setup();
    walk.targetGate({ gate:'arena', requestId:1 });
    walk.update(Infinity,view);
    assert.equal(walk.target,null);
    assert.deepEqual(log.map(e=>e.gate), ['arena']);
  }
});

test('[Req 15-G/H] face the projected diagonal through arrival, with a stable vertical tie at 45°', () => {
  for (const [width, height] of [[320, 568], [1440, 900]]) {
    const view = fieldCamera(width, height, { x: 0, y: 0, width, height }, map);
    // Keep the entire segment on one slope. Both screens use the same world map.
    const rise = view.worldY(700) - view.worldY(640);
    for (const fps of [30, 60]) for (const dir of [-1, 1]) {
      for (const offset of [-1, 0, 1]) {
        const { walk } = setup();
        const a = { x: 800, y: 640 };
        const b = { x: a.x + rise + offset, y: 700 };
        const destination = dir > 0 ? b : a;
        const expected = offset > 0 ? (dir > 0 ? 'right' : 'left') : (dir > 0 ? 'down' : 'up');
        Object.assign(walk.foot, dir > 0 ? a : b);
        walk.move(destination);
        const ticks = Math.ceil(Math.hypot(rise + offset, rise) * fps / 240);
        for (let tick = 0; tick < ticks; tick++) {
          walk.update(1000 / fps, view);
          assert.equal(walk.foot.facing, expected, JSON.stringify({ width, fps, dir, offset, tick }));
          assert.equal(!!walk.target, tick + 1 < ticks);
        }
        walk.update(1000 / fps, view);
        assert.deepEqual(walk.foot, { ...destination, facing: expected });
      }
    }
  }
});
