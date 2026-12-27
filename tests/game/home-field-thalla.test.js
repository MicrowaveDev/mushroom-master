import test from 'node:test';
import assert from 'node:assert/strict';
import map from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { fieldCamera } from '../../web/src/home-field/camera.js';
import { estateMap } from '../../web/src/home-field/estate.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { thallaPose } from '../../web/src/home-field/thallaPose.js';

function camera(width, height, field = map) {
  return fieldCamera(width, height, { x: 0, y: 0, width, height }, field);
}

test('[Req 15-A] B3 advances all six slots by ground distance at phone and desktop zoom', () => {
  for (const [width, height, size] of [[320, 568, 68], [390, 844, 80], [1440, 900, 80]]) {
    const view = camera(width, height);
    for (const fps of [30, 60, 120]) {
      const walk = createWalk(map, () => 'thalla', () => {});
      walk.steer(1, 0);
      const frames = [];
      let pose;
      for (let i = 0; i < fps; i++) {
        const distance = walk.update(1000 / fps, view);
        pose = thallaPose(pose, distance, walk, size / 56 / view.zoom, 1000 / fps, false);
        const travel = (walk.foot.x - map.spawn.x) * view.zoom;
        assert.equal(pose.frame, 26 + Math.floor(travel / (size * 6 / 56) + 1e-9) % 6);
        if (frames.at(-1) !== pose.frame) frames.push(pose.frame);
      }
      assert.deepEqual(frames.slice(0, 7), [26, 27, 28, 29, 30, 31, 26]);
    }
  }
});

test('[Req 15-A] follow, pause and resize preserve fractional progress through a turn', () => {
  const field = estateMap(map);
  const phone = camera(390, 844, field);
  const desktop = camera(1440, 900, field);
  const walk = createWalk(field, () => 'thalla', () => {});
  walk.foot.x = 1500;
  walk.steer(1, 0);
  const distance = walk.update(50, phone);
  assert.ok(phone.follow(walk.foot.x));
  const pose = thallaPose(null, distance, walk, 4, 50, false);
  assert.equal(pose.phase, 0.5);
  assert.ok(phone.pan(-50, 0));
  assert.deepEqual(thallaPose(pose, 0, walk, 4, 5000, false), pose);
  assert.deepEqual(thallaPose(pose, 0, walk, 1.5, 0, false), pose);
  walk.steer(0, -1);
  const turn = walk.update(25, desktop);
  const up = thallaPose(pose, turn, walk, 1.5, 25, false);
  assert.equal(up.frame, 11);
  walk.steer(0, 0);
  const stopped = thallaPose(up, 0, walk, 1.5, 16, false);
  assert.deepEqual(stopped, { frame: 8, idle: 0 });
  assert.equal(thallaPose(stopped, 0, walk, 1.5, 600, false).frame, 9);
});

test('[Req 15-G] [Req 15-I] projected gate travel keeps navigation timing, arrival and still pose', () => {
  const view = camera(390, 844);
  for (const reduced of [false, true]) {
    const entries = [];
    const walk = createWalk(map, () => 'thalla', (name, data) => entries.push([name, data.gate]));
    walk.targetGate({ gate: 'arena', requestId: 1 });
    let pose;
    let ticks = 0;
    while (walk.target && ticks < 200) {
      const distance = walk.update(reduced ? Infinity : 25, view);
      if (reduced) assert.equal(distance, 0);
      ticks++;
      pose = thallaPose(pose, distance, walk, 4, 25, reduced);
      if (walk.target) assert.equal(pose.frame % 8, 2 + Math.floor(ticks / 4) % 6);
    }
    const { approach } = map.hotspots.find(h => h.id === 'arena');
    assert.deepEqual([walk.foot.x, walk.foot.y], [approach.x, approach.y]);
    assert.deepEqual(entries, [['field-entry', 'arena']]);
    assert.equal(pose.frame % 8, 0);
    assert.equal(ticks, reduced ? 1 : 107);
    if (reduced) assert.deepEqual(thallaPose(pose, 0, walk, 4, 600, true), pose);
  }
});

test('[Req 15-A] a sharp estate detour advances the same gait in one tick or ten', () => {
  const field = estateMap(map);
  const view = camera(390, 844, field);
  function traverse(parts) {
    const walk = createWalk(field, () => 'thalla', () => {});
    walk.move({ x: 1980, y: 1600 });
    let pose;
    function tick(ms) {
      const distance = walk.update(ms, view);
      pose = thallaPose(pose, distance, walk, 4, ms, false);
      return distance;
    }
    for (let i = 0; i < 27; i++) tick(50);
    const start = view.project(walk.foot);
    let total = 0;
    for (let i = 0; i < parts; i++) total += tick(50 / parts);
    const end = view.project(walk.foot);
    assert.ok(Math.hypot(end.x - start.x, end.y - start.y) / view.zoom < 3);
    assert.ok(Math.abs(total - 12) < 1e-8);
    return pose;
  }
  const whole = traverse(1);
  const split = traverse(10);
  assert.equal(whole.frame, 4);
  assert.equal(split.frame, whole.frame);
  assert.ok(Math.abs(whole.phase - split.phase) < 1e-8);
});

test('[Req 15-H] the last sweep counts only travel up to the bush', () => {
  const view = camera(390, 844);
  const walk = createWalk(map, () => 'thalla', () => {});
  Object.assign(walk.foot, { x: 1040, y: 880 });
  walk.steer(-1, 0);
  const distance = walk.update(50, view);
  assert.equal(walk.target, null);
  assert.ok(distance > 9 && distance < 10);
  assert.equal(distance, 1040 - walk.foot.x);
  assert.equal(walk.update(50, view), 0);
});
