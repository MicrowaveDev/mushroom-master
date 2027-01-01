import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorialController } from '@microwavedev/backpack-game-core/client/tutorial';
import { syncShopHints } from '../../web/src/components/prep/shopHints.js';

function workshop() {
  const tutorial = createTutorialController();
  const state = {
    screen: 'prep', gameRun: { player: { coins: 3 } },
    gameRunShopOffer: ['bag', 'item']
  };
  const sync = () => syncShopHints(tutorial.state, state, {
    getArtifact: id => ({ id, family: id, price: id === 'bag' ? 3 : 1 }),
    getArtifactPrice: item => item.price
  });
  return { tutorial, state, sync };
}

test('A missing bag defers to refresh and returns when affordable without marking it seen', async () => {
  const { tutorial, state, sync } = workshop();
  await tutorial.emit({ type: 'bag_offer_visible' });
  await tutorial.emit({ type: 'later_round_prep' });
  state.gameRunShopOffer = ['item'];
  sync();
  assert.equal(tutorial.activeStep.id, 'refresh_shop');
  await tutorial.dismissCurrent();
  state.gameRun.player.coins = 2;
  state.gameRunShopOffer = ['bag'];
  sync();
  assert.equal(tutorial.activeStep, null);
  assert.deepEqual(tutorial.state.preferences.seenStepIds, ['refresh_shop']);
  state.gameRun.player.coins = 3;
  sync();
  assert.equal(tutorial.activeStep.id, 'bags_add_space');
  await tutorial.dismissCurrent();
  sync();
  assert.equal(tutorial.activeStep, null);
});

test('Buying a bag before the first artifact gives placement priority and keeps the first purchase pending', async () => {
  const { tutorial, state, sync } = workshop();
  await tutorial.emit({ type: 'prep_ready' });
  await tutorial.emit({ type: 'bag_offer_visible' });
  await tutorial.emit({ type: 'bag_bought' });
  state.gameRunShopOffer = ['item'];
  sync();
  assert.equal(tutorial.activeStep.id, 'place_bag');
  await tutorial.emit({ type: 'bag_placed' });
  sync();
  assert.equal(tutorial.activeStep.id, 'buy_first_item');
  assert.equal(tutorial.state.queuedSteps.length, 0);
});

test('[Req 2-G] restored bag takes priority over battle advice with zero coins', async () => {
  const { tutorial, state, sync } = workshop();
  state.gameRun.player.coins = 0;
  await tutorial.emit({ type: 'artifact_placed' });
  await tutorial.emit({ type: 'bag_bought' });
  sync();
  assert.equal(tutorial.activeStep.id, 'place_bag');
  await tutorial.emit({ type: 'bag_placed' });
  sync();
  assert.equal(tutorial.activeStep.id, 'automatic_artifacts');
});
