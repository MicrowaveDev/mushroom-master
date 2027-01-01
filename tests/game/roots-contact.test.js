import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import original from '../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { getHomeFieldConfig } from '../../app/server/services/home-field-config.js';
import { createWalk } from '../../web/src/home-field/navigation/walk.js';
import { rootsContact } from '../../web/src/home-field/rootsContact.js';

test('[Req 15-Y] Roots can be disabled and does not override the Phaser kill switch', () => {
  const prior = process.env;
  try {
    process.env = { ...prior, HOME_FIELD_FORCE_FALLBACK: 'true', HOME_FIELD_G2: 'false' };
    assert.equal(getHomeFieldConfig().roots, undefined);
    process.env.HOME_FIELD_G2 = 'true';
    assert.equal(getHomeFieldConfig().roots, true);
    assert.equal(getHomeFieldConfig().forceFallback, true);
  } finally { process.env = prior; }
});

test('[Req 15-Y] explicit contact only, interruption cannot transfer to another walk', async () => {
  const events = new EventEmitter();
  const game = { events };
  let hero = 'thalla';
  const map = structuredClone(original);
  const walk = createWalk(map, () => hero, (...args) => events.emit(...args));
  const contact = rootsContact({ game }, walk);
  walk.move({ x: 1080, y: 760 });
  walk.update(Infinity);
  contact.update();
  const abandoned = contact.wake();
  assert.equal(await contact.wake(), false);
  walk.move(map.spawn);
  assert.equal(await abandoned, false);
  const changed = contact.wake();
  hero = 'lomie';
  walk.update(Infinity);
  assert.equal(await changed, false);
  const reached = contact.wake();
  walk.update(Infinity);
  contact.update();
  assert.equal(await reached, true);
  game.covered = true;
  assert.equal(await contact.wake(), false);
  game.covered = false;
  const leaving = contact.wake();
  contact.dispose();
  assert.equal(await leaving, false);
  assert.equal(events.listenerCount('field-cancel'), 0);
});
