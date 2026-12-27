import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldMode, fieldSheet } from '../../web/src/home-field/eligibility.js';

const homeField = { enabled: true, renderer: 'phaser' };
const bootstrap = { homeField, player: { id: 1 }, activeMushroomId: 'thalla', mushrooms: [{ id: 'thalla' }] };

test('[Req 15-A/L] graphics eligibility never selects a separate player interface', () => {
  for (const flags of [{ pilot: true }, { playground: true }]) {
    const mode = patch => fieldMode({ ...bootstrap, ...patch }, flags);
    assert.equal(mode({}), 'field');
    assert.equal(mode({ activeMushroomId: null }), 'field');
    assert.equal(mode({ activeMushroomId: 'lomie' }), 'static');
    assert.equal(mode({ mushrooms: [] }), 'static');
    assert.equal(mode({ homeField: { ...homeField, forceFallback: true } }), 'forced');
    assert.equal(mode({ homeField: { ...homeField, renderer: 'other' } }), 'static');
    assert.equal(mode({ homeField: { ...homeField, enabled: false } }), flags.playground ? 'field' : 'static');
    assert.equal(mode({ classicHome: true }), 'field');
  }
});

test('[Req 15-L] mismatched profile and unknown appearance cannot borrow the pilot sprite', () => {
  const pilot = { pilot: true };
  assert.equal(fieldSheet(bootstrap, pilot).id, 'thalla');
  assert.equal(fieldSheet({ ...bootstrap, activeCharacterId: 'other' }, pilot), null);
  const progression = { thalla: { activePortrait: 'unknown' } };
  assert.equal(fieldSheet({ ...bootstrap, progression }, pilot), null);
  assert.equal(fieldMode({ ...bootstrap, progression }, pilot), 'static');
});
