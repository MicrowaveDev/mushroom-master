import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mushrooms, PORTRAIT_VARIANTS, STARTER_PRESETS, STARTER_PRESET_VARIANTS,
  getStarterPreset, getArtifactById, getEligibleCharacterItems, combatArtifacts
} from '../../app/server/game-data.js';
import { getEarnedRunAchievements, runAchievements } from '../../app/shared/run-achievements.js';
import { buildSeasonImageEntries } from '../../app/scripts/lib/season-sheet-helpers.js';
import { messages } from '../../web/src/i18n.js';
import { query } from '../../app/server/db.js';
import { freshDb, createPlayer, getShopOffer } from './helpers.js';
import {
  selectActiveMushroom, getPlayerState, switchPreset, startGameRun, resolveRound,
  refreshRunShop, abandonGameRun, addFriendByCode, createRunChallenge, acceptFriendChallenge
} from '../../app/server/services/game-service.js';

const items = ['corven_mended_leaf', 'corven_wing_mask', 'corven_echo_of_ash', 'corven_black_requiem'];
const badges = ['corven_first_breath', 'corven_grove_echo', 'corven_new_shoot'];

test('[Req 3-F, 14-F/G] Corven has one free portrait, localized skills and three two-coin presets', () => {
  const hero = mushrooms.find(m => m.id === 'corven');
  assert.deepEqual(hero.baseStats, { health: 75, attack: 15, speed: 6, defense: 4 });
  assert.deepEqual(getArtifactById('corven_last_note').bonus, { stunChance: 7, speed: 1 });
  assert.equal(hero.loreSlug, 'corven');
  assert.equal(hero.imagePath, '/portraits/corven/default.png');
  assert.deepEqual(PORTRAIT_VARIANTS.corven.map(p => [p.id, p.cost, p.path]), [['default', 0, hero.imagePath]]);
  assert.deepEqual(STARTER_PRESETS.corven, ['corven_last_note', 'sporeblade']);
  assert.deepEqual(getStarterPreset('corven', 'unknown').map(p => p.artifactId), STARTER_PRESETS.corven);
  assert.equal(getArtifactById('corven_last_note').starterOnly, true);
  assert.deepEqual(STARTER_PRESET_VARIANTS.corven.map(p => p.requiredLevel), [0, 5, 10]);
  for (const preset of STARTER_PRESET_VARIANTS.corven) {
    assert.equal(preset.items[0], 'corven_last_note');
    assert.deepEqual(preset.items.map(id => getArtifactById(id).price), [1, 1]);
  }
  for (const lang of ['ru', 'en']) {
    assert.ok(messages[lang].entrySummary.corven);
    for (const entry of [hero.passive, hero.active, ...items.map(getArtifactById), getArtifactById('corven_last_note')]) {
      assert.ok(entry.name[lang] && entry.description[lang]);
    }
  }
});

test('[Req 4-P/Q, 14-H] each Corven item unlocks only at its threshold and stays outside the common pool', () => {
  for (const [i, level] of [5, 8, 12, 16].entries()) {
    for (const n of [level - 1, level]) {
      assert.deepEqual(getEligibleCharacterItems('corven', n).map(a => a.id), items.slice(0, i + Number(n === level)));
    }
  }
  assert.ok(combatArtifacts.every(a => !a.id.startsWith('corven_')));
});

test('[Req 4-R/S/T, 14-G] Corven solo offers follow progression and challenge refresh honors the lower level', async () => {
  await freshDb();
  const a = (await createPlayer({ username: 'corven_a' })).player;
  const b = (await createPlayer({ username: 'corven_b' })).player;
  for (const player of [a, b]) await selectActiveMushroom(player.id, 'corven');
  await assert.rejects(switchPreset(a.id, 'corven', 'swift'));
  await query("UPDATE player_mushrooms SET mycelium = 350 WHERE player_id = $1 AND mushroom_id = 'corven'", [a.id]);
  assert.deepEqual((await getPlayerState(a.id)).progression.corven.presets.map(p => p.unlocked), [true, true, false]);
  await switchPreset(a.id, 'corven', 'swift');
  const solo = await startGameRun(a.id, 'solo');
  const checkOffer = async (id, round, expected) => {
    const offer = await getShopOffer(id, a.id, round);
    assert.equal(offer.length, 5);
    assert.deepEqual(offer.filter(key => getArtifactById(key).characterItem), expected);
  };
  await checkOffer(solo.id, 1, [items[0]]);
  await refreshRunShop(a.id, solo.id);
  await checkOffer(solo.id, 1, [items[0]]);
  await resolveRound(a.id, solo.id);
  await checkOffer(solo.id, 2, [items[0]]);
  await abandonGameRun(a.id, solo.id);
  await addFriendByCode(a.id, b.friend_code);
  const challenge = await createRunChallenge(a.id, b.id);
  const run = await acceptFriendChallenge(challenge.id, b.id);
  await checkOffer(run.id, 1, []);
  await refreshRunShop(a.id, run.id);
  await checkOffer(run.id, 1, []);
});

test('[Req 9-G] Corven badges use localized copy, distinct milestones and matching generation IDs', () => {
  const context = { mushroomId: 'corven', roundsCompleted: 9, wins: 7, losses: 2, seasonLevel: 'gold', seasonPoints: 70 };
  const earned = (changes, lang = 'en') => getEarnedRunAchievements({ ...context, ...changes }, lang)
    .filter(a => a.characterId === 'corven');
  assert.deepEqual(earned({ mushroomId: 'thalla' }), []);
  assert.deepEqual(earned({ roundsCompleted: 2, wins: 0 }), []);
  assert.deepEqual(earned({ wins: 4, seasonPoints: 24 }).map(a => a.id), badges.slice(0, 1));
  assert.deepEqual(earned({ wins: 4, seasonPoints: 25 }).map(a => a.id), badges.slice(0, 2));
  for (const changes of [{ losses: 3 }, { seasonLevel: 'silver' }, { seasonPoints: 69 }]) {
    assert.deepEqual(earned(changes).map(a => a.id), badges.slice(0, 2));
  }
  for (const lang of ['ru', 'en']) {
    const all = earned({}, lang);
    assert.deepEqual(all.map(a => a.id), badges);
    for (const [i, a] of all.entries()) {
      assert.equal(a.accent, 'corven');
      assert.equal(a.name, runAchievements.characters.corven[i].name[lang]);
      assert.equal(a.lore, runAchievements.characters.corven[i].lore[lang]);
    }
  }
  assert.deepEqual(buildSeasonImageEntries().filter(e => e.characterId === 'corven').map(e => e.id),
    badges.map(id => 'ach_' + id));
});
