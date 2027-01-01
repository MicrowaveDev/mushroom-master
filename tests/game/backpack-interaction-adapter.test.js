import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpackInteractionState } from '@microwavedev/backpack-game-core/vue/composables';
import { mushroomBackpackRows, useMushroomBackpackInteraction } from '../../web/src/composables/useBackpackInteraction.js';

function setup(save) {
  const catalog = new Map([
    ['starter_bag', { id: 'starter_bag', family: 'bag', width: 3, height: 3 }],
    ['moss_pouch', { id: 'moss_pouch', family: 'bag', width: 1, height: 2 }],
    ['needle', { id: 'needle', family: 'weapon', width: 1, height: 1 }]
  ]);
  const getArtifact = (id) => catalog.get(id);
  const state = {
    activeBags: [{ id: 'bag', artifactId: 'starter_bag', anchorX: 0, anchorY: 0 }],
    builderItems: [{ id: 'first', artifactId: 'needle', x: 0, y: 0, width: 1, height: 1 }],
    containerItems: [{ id: 'second', artifactId: 'needle' }], rotatedBags: [],
    gameRun: { id: 'run', loadoutItems: [] }, error: ''
  };
  const interaction = useMushroomBackpackInteraction({ state,
    interactionState: createBackpackInteractionState(), getArtifact,
    effectiveRows: () => 6, persistRunLoadout: save });
  return { state, getArtifact, interaction };
}

test('Mushroom adapter preserves duplicate row identity and awaits the strict save', async () => {
  let release;
  let strict;
  const pending = new Promise((resolve) => { release = resolve; });
  const { state, getArtifact, interaction } = setup((options) => { strict = options.strict; return pending; });
  assert.equal(interaction.select('second'), true);
  const saving = interaction.placeAt({ x: 1, y: 0 });
  assert.equal(interaction.state.busy, true);
  assert.equal(strict, true);
  assert.equal(state.actionInFlight, true);
  release({ id: 'run', loadoutItems: mushroomBackpackRows(state, getArtifact) });
  assert.equal(await saving, true);
  assert.equal(state.actionInFlight, false);
  const rows = mushroomBackpackRows(state, getArtifact);
  assert.deepEqual(rows.filter((row) => row.artifactId === 'needle').map((row) => [row.id, row.x]),
    [['first', 0], ['second', 1]]);
  assert.equal(state.containerItems.length, 0);
  assert.equal(state.gameRun.loadoutItems.find((row) => row.id === 'second').x, 1);
});

test('Mushroom adapter rolls back every preparation bucket after a rejected save', async () => {
  const { state, interaction } = setup(async () => { throw new Error('offline'); });
  const previous = { builderItems: state.builderItems, activeBags: state.activeBags,
    containerItems: state.containerItems, rotatedBags: state.rotatedBags };
  assert.equal(interaction.select('second'), true);
  assert.equal(await interaction.placeAt({ x: 1, y: 0 }), false);
  for (const [name, value] of Object.entries(previous)) assert.equal(state[name], value);
  assert.equal(interaction.state.messageCode, 'save_failed');
  assert.equal(state.actionInFlight, false);
  interaction.cancel();
});

test('[Req 2-G/K] Auto requires confirmation of the selected pouch, then retries without moving its twin', async () => {
  let confirm = false;
  const { state, getArtifact, interaction } = setup(async () => ({
    id: 'run',
    loadoutItems: mushroomBackpackRows(state, getArtifact).map(row =>
      row.id === 'new' && !confirm ? { ...row, active: false, x: -1, y: -1 } : row)
  }));
  state.activeBags.push({ id: 'old', artifactId: 'moss_pouch', anchorX: 3, anchorY: 0 });
  state.containerItems.push({ id: 'new', artifactId: 'moss_pouch' });
  interaction.select('new');
  assert.equal(await interaction.autoPlace(), false);
  assert.equal(interaction.state.messageCode, 'save_failed');
  assert.equal(interaction.state.selectedId, 'new');
  assert.equal(state.containerItems.at(-1).id, 'new');
  confirm = true;
  assert.equal(await interaction.autoPlace(), true);
  assert.deepEqual(state.activeBags.slice(1).map(b => [b.id, b.anchorX, b.anchorY]),
    [['old', 3, 0], ['new', 3, 1]]);
});

test('[Req 2-G/K] Auto keeps a pouch in Stock when no expansion fits', async () => {
  let saves = 0;
  const { state, interaction } = setup(async () => { saves++; });
  // Alternate columns so the last free cells cannot fit a vertical pouch either.
  for (let y = 0; y < 6; y++) {
    for (const x of y < 3 ? [3 + y % 2] : [0, 2, 4]) {
      state.activeBags.push({ id: x + '-' + y, artifactId: 'moss_pouch', anchorX: x, anchorY: y });
    }
  }
  state.containerItems.push({ id: 'pouch', artifactId: 'moss_pouch' });
  interaction.select('pouch');
  assert.equal(await interaction.autoPlace(), false);
  assert.equal(interaction.state.messageCode, 'no_space');
  assert.equal(interaction.state.selectedId, 'pouch');
  assert.equal(saves, 0);
  interaction.cancel();
});

test('[Req 2-G] Auto diagnostics correlate a rejected save without blocking retry or tracking manual placement', async t => {
  const events = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/client-events');
    events.push(JSON.parse(options.body));
    throw new Error('analytics offline');
  });
  const attempts = [];
  const { state, interaction } = setup(async ({ attemptId }) => {
    attempts.push(attemptId);
    throw Object.assign(new Error('private response body'), { status: 409 });
  });
  state.sessionKey = 'dummy-secret';
  state.gameRun.currentRound = 1;
  interaction.select('second');
  assert.equal(await interaction.autoPlace('footer'), false);
  assert.equal(interaction.state.messageCode, 'save_failed');
  assert.deepEqual(events.map(event => event.event), ['auto_start', 'auto_result']);
  assert.ok(attempts[0]);
  assert.ok(events.every(e => e.detail.attemptId === attempts[0] && e.detail.source === 'footer'));
  assert.equal(events[1].detail.status, 409);
  assert.equal(events[1].detail.outcome, 'http_error');
  assert.doesNotMatch(JSON.stringify(events), /dummy-secret|private response body|second/);
  await interaction.placeAt({x:1, y:0});
  assert.equal(attempts[1], undefined);
  assert.equal(events.length, 2);
  interaction.cancel();
});
