import assert from 'node:assert/strict';
import test from 'node:test';
import { formatReplayEvent as formatCore } from '@microwavedev/backpack-game-core/client';
import { ReplayDetailScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { formatReplayEvent } from '../../web/src/replay/format.js';
import { breakdown } from '../../web/src/home-field/duel/feedback.js';
import ArenaStage from '../../web/src/home-field/ArenaStage.js';

const battle = { snapshots: { left: { mushroomId: 'corven' }, right: { characterId: 'corven' } } };
const hit = { type: 'action', actorSide: 'right', targetSide: 'left', actionName: 'Black Requiem', damage: 1, blockedDamage: 7 };
const attack = { characterId: 'corven', sourceSide: 'right', skill: 'black_requiem', phase: 'attack', amount: 1 };
const echo = { characterId: 'corven', sourceSide: 'left', skill: 'echo_of_ash', phase: 'consume', amount: 2 };
const args = lang => [battle, () => lang === 'ru' ? 'Корвен' : 'Corven', () => lang === 'ru' ? 'Чёрный Реквием' : 'Black Requiem', lang];

test('Old replays, skips and unsupported effects keep the core display', () => {
  for (const event of [hit, { ...hit, type: 'skip', characterEffects: [attack] },
    { ...hit, characterEffects: [null, { ...attack, sourceSide: 'left' }, { ...attack, skill: 'unknown' }] }]) {
    assert.deepEqual(formatReplayEvent(event, ...args('ru')), formatCore(event, ...args('ru')));
  }
});

for (const lang of ['ru', 'en']) {
  test('Mirror journal attributes both skills without changing speech, gear or recap · ' + lang, () => {
    for (const absorbed of [0, 1, 2]) {
      const event = { ...hit, characterEffects: [attack, { ...echo, absorbed }] };
      const display = formatReplayEvent(event, ...args(lang));
      const { characterNotes, ...base } = display;
      assert.deepEqual(base, formatCore(hit, ...args(lang)));
      assert.equal(characterNotes.right, lang === 'ru' ? '+1 к урону до брони' : '+1 damage before armor');
      assert.ok(characterNotes.left.endsWith(absorbed + (lang === 'ru' ? ' из 2' : ' of 2')));
      const row = { ...event, display, text: display.logText };
      const entry = ArenaStage.methods.journalEntry.call(ArenaStage.methods, row);
      assert.equal(entry, display.logText + ' ' + characterNotes.right + ' · ' + characterNotes.left);
      assert.deepEqual(breakdown(row, () => assert.fail('Unexpected artifact'), lang), { items: [], other: '' });
      const [left, right] = ReplayDetailScreen.computed.battleRecapRows.call({
        state: { currentBattle: { events: [row] } }, combatantName: side => side,
        blockedDamageForEvent: ReplayDetailScreen.methods.blockedDamageForEvent
      });
      assert.equal(left.damageBlocked, 7);
      assert.equal(right.damageDealt, 1);
    }
  });
}
