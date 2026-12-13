import test from 'node:test';
import assert from 'node:assert/strict';
import { presentation } from '../../web/src/home-field/eligibility.js';

const pilot = { pilot: true };
const dev = { playground: true };
const homeField = { enabled: true, renderer: 'phaser' };
const bootstrap = { homeField, player: { id: 1 }, activeMushroomId: 'thalla', mushrooms: [{ id: 'thalla' }] };
const session = { sessionKey: 'local', bootstrapReady: true, bootstrap };

test('[Req 15-L] static entry before authenticated bootstrap requires explicit admission', () => {
  for (const flags of [pilot, dev, {}]) {
    const pending = presentation({ ...session, bootstrapReady: false }, flags);
    assert.equal(pending.entry, !!(flags.pilot || flags.playground));
    assert.equal(pending.immersive, false);
    assert.equal(presentation({ ...session, sessionKey: '' }, flags).immersive, false);
  }
  assert.equal(presentation(session).immersive, false);
});

test('[Req 15-A/L] shared presentation honors rollback, roster and Classic', () => {
  for (const flags of [pilot, dev]) {
    const mode = patch => presentation({ ...session, bootstrap: { ...bootstrap, ...patch } }, flags);
    assert.equal(mode({}).immersive, true);
    assert.equal(mode({ activeMushroomId: null }).immersive, true);
    assert.equal(mode({ activeMushroomId: 'lomie' }).immersive, false);
    assert.equal(mode({ mushrooms: [] }).immersive, false);
    assert.equal(mode({ player: null }).immersive, false);
    assert.equal(mode({ homeField: { ...homeField, forceFallback: true } }).mode, 'forced');
    assert.equal(mode({ homeField: { ...homeField, renderer: 'other' } }).immersive, false);
    assert.equal(mode({ homeField: { ...homeField, enabled: false } }).immersive, flags === dev);
    assert.deepEqual(presentation({ ...session, classicHome: true }, flags),
      { mode: 'field', canOpen: true, immersive: false, entry: false });
  }
});
