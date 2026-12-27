import assert from 'node:assert/strict';
import test from 'node:test';
import { HomeScreen as CoreHomeScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { WalletPanel } from '@microwavedev/backpack-game-core/vue/components';
import { HomeScreen as MushroomHomeScreen } from '../../web/src/pages/HomeScreen.js';
import { getSeasonProgressSummary } from '../../app/shared/season-levels.js';
import { getRunAchievementsByIds, getNextRunAchievementHint } from '../../app/shared/run-achievements.js';
import { messages } from '../../web/src/i18n.js';

function viewModel(state, extra = {}, component = CoreHomeScreen) {
  const wrapper = {
    state,
    t: messages[state.lang || 'en']
  };
  // Exercise the shared core contract without importing that screen into the player client.
  const vm = {
    state: MushroomHomeScreen.computed.normalizedState.call(wrapper),
    t: MushroomHomeScreen.computed.normalizedText.call(wrapper),
    getSeasonProgressSummary,
    getAchievementsByIds: getRunAchievementsByIds,
    getNextAchievementHint: getNextRunAchievementHint,
    ...extra
  };
  for (const [key, method] of Object.entries(component.methods || {})) {
    vm[key] = method.bind(vm);
  }
  for (const [key, getter] of Object.entries(component.computed)) {
    Object.defineProperty(vm, key, {
      enumerable: true,
      get: () => getter.call(vm)
    });
  }
  return vm;
}

test('home screen exposes persisted season progress and recent achievements', () => {
  const vm = viewModel({
    lang: 'en',
    leaderboard: [],
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [],
      progression: {},
      season: {
        totalPoints: 140,
        levelId: 'diamond',
        peakPoints: 140,
        peakLevelId: 'diamond',
        recentAchievements: [
          { id: 'season_diamond_node', earnedAt: '2026-04-26T22:00:00.000Z' },
          { id: 'perfect_circle', earnedAt: '2026-04-26T22:00:00.000Z' }
        ]
      }
    }
  });

  assert.equal(vm.seasonSummary.id, 'diamond');
  assert.equal(vm.seasonSummary.totalPoints, 140);
  assert.equal(vm.seasonSummary.peakLevelId, 'diamond');
  assert.equal(vm.seasonSummary.peakPoints, 140);
  assert.deepEqual(vm.seasonAchievements.map((achievement) => achievement.id), ['season_diamond_node', 'perfect_circle']);
});

test('home screen exposes next achievement hint when no recent achievements exist', () => {
  const vm = viewModel({
    lang: 'en',
    leaderboard: [],
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [],
      progression: {},
      season: {
        totalPoints: 0,
        levelId: 'bronze',
        achievements: [],
        recentAchievements: []
      }
    }
  });

  assert.equal(vm.seasonAchievements.length, 0);
  assert.equal(vm.nextAchievement.id, 'first_ring_crossed');
  assert.equal(vm.nextAchievement.type, 'general');
});

test('home wallet popover exposes payment support links and checkout status', () => {
  const vm = viewModel({
    lang: 'en',
    walletPurchaseStatus: 'opened',
    leaderboard: [],
    appConfig: {
      paymentSupport: {
        supportUrl: 'https://support.example/pay',
        termsUrl: 'https://terms.example/pay'
      }
    },
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [],
      progression: {},
      season: {}
    }
  }, {}, WalletPanel);

  assert.equal(CoreHomeScreen.components.WalletPanel, WalletPanel);
  assert.equal(vm.walletPurchaseStatusText, 'Checkout opened. Wallet updates after confirmation.');
  assert.deepEqual(vm.paymentSupportEntries(), [
    { label: 'Support', url: 'https://support.example/pay' },
    { label: 'Terms', url: 'https://terms.example/pay' }
  ]);
});

test('home skin picker summarizes roll pack availability and odds', () => {
  const vm = viewModel({
    lang: 'en',
    leaderboard: [],
    walletBundlesSurface: 'web',
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [
        { id: 'thalla', name: { en: 'Thalla' }, imagePath: '/thalla.png', styleTag: 'control' },
        { id: 'axilin', name: { en: 'Axilin' }, imagePath: '/axilin.png', styleTag: 'burst' }
      ],
      activeMushroomId: 'thalla',
      assetPacks: [
        {
          id: 'season_1_portraits',
          name: { en: 'Season 1 Portrait Pack' },
          rollPriceAmount: 500,
          totalItems: 2,
          ownedCount: 1,
          remainingCount: 1,
          complete: false,
          availability: 'active',
          raritySummary: [
            { rarity: 'common', count: 1, dropWeight: 90, probability: 0.75 },
            { rarity: 'rare', count: 1, dropWeight: 30, probability: 0.25 }
          ],
          guarantees: {
            rules: [
              { id: 'one_rare_plus', minRarity: 'rare', count: 1 }
            ]
          },
          pity: {
            rules: [
              { id: 'epic_pity', minRarity: 'epic', threshold: 5, remaining: 2, active: false }
            ]
          },
          items: [
            { assetId: 'portrait.thalla.1', rarity: 'rare', dropWeight: 30 },
            { assetId: 'portrait.axilin.1', rarity: 'common', dropWeight: 90 }
          ]
        }
      ],
      progression: {
        thalla: {
          portraits: [
            { id: 'default', unlocked: true, owned: true, assetId: 'portrait.thalla.default', name: { en: 'Default' } },
            {
              id: '1',
              unlocked: false,
              owned: false,
              rollAvailable: true,
              packId: 'season_1_portraits',
              assetId: 'portrait.thalla.1',
              name: { en: 'Mooncap' }
            }
          ]
        },
        axilin: {
          portraits: [
            { id: '1', unlocked: true, owned: true, assetId: 'portrait.axilin.1', name: { en: 'Amber' } }
          ]
        }
      },
      season: {}
    }
  });

  assert.equal(vm.rollPackSummaries.length, 1);
  assert.deepEqual(vm.rollPackSummaries[0], {
    id: 'season_1_portraits',
    name: 'Season 1 Portrait Pack',
    total: 2,
    owned: 1,
    left: 1,
    rollSize: 1,
    nextRollItemCount: 1,
    active: true,
    availabilityLabel: '',
    price: 500,
    complete: false,
    duplicateEnabled: false,
    uniqueComplete: false,
    copyComplete: false,
    duplicateCopies: 0,
    canRoll: true,
    canBurn: false,
    burnRuleId: null,
    burnCost: 0,
    burnRarity: '',
    odds: 'Common 75% · Rare 25%',
    guaranteeText: 'Guarantee: 1 Rare+',
    pityText: 'Epic+ pity in 2 opens',
    duplicateText: ''
  });
});

test('home skin picker keeps duplicate-complete packs rollable and burnable', () => {
  const vm = viewModel({
    lang: 'en',
    leaderboard: [],
    walletBundlesSurface: 'web',
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [
        { id: 'thalla', name: { en: 'Thalla' }, imagePath: '/thalla.png', styleTag: 'control' }
      ],
      activeMushroomId: 'thalla',
      assetPacks: [
        {
          id: 'season_1_portraits',
          name: { en: 'Season 1 Portrait Pack' },
          rollPriceAmount: 10,
          totalItems: 1,
          ownedCount: 1,
          remainingCount: 0,
          complete: false,
          uniqueComplete: true,
          duplicatePolicy: { enabled: true, mode: 'allow_duplicates' },
          duplicateCopies: 2,
          rollableCount: 1,
          availability: 'active',
          burn: {
            rules: [
              { id: 'two_common_to_rare', sourceRarity: 'common', sourceCount: 2, ready: true }
            ]
          },
          items: [
            { assetId: 'portrait.thalla.1', rarity: 'common', dropWeight: 1 }
          ]
        }
      ],
      progression: {
        thalla: {
          portraits: [
            { id: '1', unlocked: true, owned: true, assetId: 'portrait.thalla.1', name: { en: 'Mooncap' } }
          ]
        }
      },
      season: {}
    }
  });

  assert.deepEqual(vm.rollPackSummaries[0], {
    id: 'season_1_portraits',
    name: 'Season 1 Portrait Pack',
    total: 1,
    owned: 1,
    left: 0,
    rollSize: 1,
    nextRollItemCount: 1,
    active: true,
    availabilityLabel: '',
    price: 10,
    complete: false,
    duplicateEnabled: true,
    uniqueComplete: true,
    copyComplete: false,
    duplicateCopies: 2,
    canRoll: true,
    canBurn: true,
    burnRuleId: 'two_common_to_rare',
    burnCost: 2,
    burnRarity: 'Common',
    odds: 'Common 100%',
    guaranteeText: '',
    pityText: '',
    duplicateText: 'Duplicates: 2'
  });
});

test('home skin picker summarizes capped duplicate packs as copy-complete', () => {
  const vm = viewModel({
    lang: 'en',
    leaderboard: [],
    walletBundlesSurface: 'web',
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [
        { id: 'thalla', name: { en: 'Thalla' }, imagePath: '/thalla.png', styleTag: 'control' }
      ],
      activeMushroomId: 'thalla',
      assetPacks: [
        {
          id: 'season_1_portraits',
          name: { en: 'Season 1 Portrait Pack' },
          rollPriceAmount: 10,
          totalItems: 1,
          ownedCount: 1,
          remainingCount: 0,
          complete: true,
          uniqueComplete: true,
          copyComplete: true,
          duplicatePolicy: { enabled: true, mode: 'allow_duplicates', maxCopiesPerAsset: 2 },
          duplicateCopies: 1,
          rollableCount: 0,
          availability: 'active',
          items: [
            { assetId: 'portrait.thalla.1', rarity: 'common', dropWeight: 1, ownedCopies: 2, copyLimit: 2, copyCapped: true }
          ]
        }
      ],
      progression: {
        thalla: {
          portraits: [
            { id: '1', unlocked: true, owned: true, assetId: 'portrait.thalla.1', name: { en: 'Mooncap' } }
          ]
        }
      },
      season: {}
    }
  });

  const summary = vm.rollPackSummaries[0];
  assert.equal(summary.complete, true);
  assert.equal(summary.copyComplete, true);
  assert.equal(summary.canRoll, false);
  assert.equal(summary.duplicateText, 'Duplicates: 1');
});

test('home skin picker describes gacha roll results and known failures', () => {
  const baseState = {
    lang: 'en',
    leaderboard: [],
    walletBundlesSurface: 'web',
    bootstrap: {
      player: { id: 'player_a' },
      mushrooms: [
        { id: 'thalla', name: { en: 'Thalla' }, imagePath: '/thalla.png', styleTag: 'control' }
      ],
      activeMushroomId: 'thalla',
      assetPacks: [],
      progression: {
        thalla: {
          portraits: [
            { id: 'default', unlocked: true, owned: true, assetId: 'portrait.thalla.default', name: { en: 'Default' } }
          ]
        }
      },
      season: {}
    }
  };

  const success = viewModel({
    ...baseState,
    assetRollStatus: 'success',
    assetRollResult: {
      assetName: { en: 'Mooncap' },
      assetId: 'portrait.thalla.1',
      rarity: 'rare'
    }
  });
  assert.deepEqual(success.assetRollFeedback, {
    status: 'success',
    title: 'New skin unlocked',
    text: 'Mooncap · Rare'
  });

  const multi = viewModel({
    ...baseState,
    assetRollStatus: 'success',
    assetRollResult: {
      count: 3,
      items: [
        { assetName: { en: 'Mooncap' }, assetId: 'portrait.thalla.1', rarity: 'rare' },
        { assetName: { en: 'Amber Veil' }, assetId: 'portrait.lomie.1', rarity: 'common' },
        { assetName: { en: 'Spore Crown' }, assetId: 'portrait.axilin.2', rarity: 'epic' }
      ]
    }
  });
  assert.deepEqual(multi.assetRollFeedback, {
    status: 'success',
    title: '3 skins unlocked',
    text: 'Mooncap · Rare | Amber Veil · Common | Spore Crown · Epic'
  });

  const complete = viewModel({
    ...baseState,
    assetRollStatus: 'complete',
    assetRollErrorMessage: 'No unowned assets left in this pack'
  });
  assert.equal(complete.assetRollFeedback.title, 'Pack not opened');
  assert.equal(complete.assetRollFeedback.text, 'Every skin in this pack is already owned.');

  const burning = viewModel({
    ...baseState,
    assetRollStatus: 'burning'
  });
  assert.deepEqual(burning.assetRollFeedback, {
    status: 'burning',
    title: 'Trading duplicates',
    text: 'Burning spare skins for a new drop.'
  });

  const burned = viewModel({
    ...baseState,
    assetRollStatus: 'burned',
    assetRollResult: {
      assetName: { en: 'Rare Bloom' },
      assetId: 'portrait.thalla.2',
      rarity: 'rare'
    }
  });
  assert.deepEqual(burned.assetRollFeedback, {
    status: 'success',
    title: 'Exchange complete',
    text: 'Rare Bloom · Rare'
  });

  const burnUnavailable = viewModel({
    ...baseState,
    assetRollStatus: 'burn_unavailable',
    assetRollErrorMessage: 'Not enough duplicate assets to burn'
  });
  assert.equal(burnUnavailable.assetRollFeedback.title, 'Pack not opened');
  assert.equal(burnUnavailable.assetRollFeedback.text, 'Not enough duplicate skins to burn yet.');
});
