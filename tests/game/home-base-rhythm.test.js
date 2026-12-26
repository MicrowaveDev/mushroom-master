import test from 'node:test';
import assert from 'node:assert/strict';
import { yardRhythm } from '../../web/src/home-field/base/rhythm.js';

test('[Req 15-B4] 120 s of empty, sparse, dense and interrupted meadow', () => {
  for (const ids of [[], ['lamp'], ['lamp','another','fly','firefly']]) {
    const clock = yardRhythm(() => 0.5);
    const starts = new Map();
    let playing;
    let end = 0;
    let count = 0;
    for (let time = 0; time <= 120000; time += 50) {
      const current = clock.update(50, ids);
      if (current?.progress === 0) {
        assert.equal(playing, undefined);
        assert.ok(time - end >= 8000);
        if (ids.length > 1) assert.ok(time - end <= 15000);
        assert.ok(time - (starts.get(current.id) ?? -Infinity) >= 30000);
        starts.set(current.id, time);
        count++;
        playing = current.id;
      } else if (current) {
        assert.equal(current.id, playing);
        assert.ok(current.progress > 0 && current.progress < 1);
      } else if (playing) {
        assert.equal(time - starts.get(playing), 1500);
        end = time;
        playing = undefined;
      }
    }
    assert.equal(count, !ids.length ? 0 : ids.length === 1 ? 4 : 9);
  }
  const clock = yardRhythm(() => 0);
  const all = ['lamp', 'fly'];
  for (let i = 0; i <= 80; i++) clock.update(100, all);
  assert.equal(clock.update(100, all).id, 'lamp');
  assert.equal(clock.update(100, ['fly']), undefined);
  assert.equal(clock.update(60000, all), undefined);
  for (let i = 0; i < 80; i++) assert.equal(clock.update(100, all), undefined);
  assert.equal(clock.update(100, all).progress, 0);
  clock.reset();
  for (let i = 0; i < 1200; i++) {
    clock.reset();
    assert.equal(clock.update(100, all), undefined);
  }
});
