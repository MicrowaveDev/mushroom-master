import test from 'node:test';
import assert from 'node:assert/strict';
import { RunCompleteScreen } from '../../web/src/pages/RunCompleteScreen.js';

const { player, lastRound, runHero } = RunCompleteScreen.computed;
function hero(gameRunResult) {
  const bootstrap = {
    player: { id: 'viewer' }, activeMushroomId: 'thalla',
    characters: [{ id: 'thalla' }, { id: 'kirt' }]
  };
  const ctx = { state: { bootstrap, gameRunResult } };
  return runHero.call({ ...ctx, player: player.call(ctx), lastRound: lastRound.call(ctx) })?.id;
}

test('[Req 12-B/F] solo Ready identifies the settled fighter even when player only carries counters', () => {
  for (const endReason of ['max_losses', 'max_rounds']) {
    const ready = { mode: 'solo', endReason, player: { completedRounds: 9 } };
    for (const mushroomId of ['thalla', 'kirt']) {
      assert.equal(hero({ ...ready, lastRound: { mushroomId } }), mushroomId);
    }
    assert.equal(hero(ready), undefined);
    assert.equal(hero({ ...ready, lastRound: { mushroomId: 'unknown' } }), undefined);
  }
});

test('[Req 12-B/E/F] a saved or challenge recap never substitutes the active hero or opponent', () => {
  const lastRound = { mushroomId: 'thalla' };
  const viewer = { mushroomId: 'kirt' };
  assert.equal(hero({ mode: 'solo', player: viewer, lastRound }), 'kirt');
  assert.equal(hero({ mode: 'solo', player: { mushroomId: 'unknown' }, lastRound }), undefined);
  const challenge = { mode: 'challenge', lastRound };
  assert.equal(hero({ ...challenge, playerResults: { viewer, opponent: lastRound } }), 'kirt');
  assert.equal(hero({ ...challenge, playerResults: { opponent: lastRound } }), undefined);
});
