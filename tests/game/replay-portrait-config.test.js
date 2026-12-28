import assert from 'node:assert/strict';
import test from 'node:test';
import { arenaSheetFor } from '../../web/src/home-field/arena-sheets.js';
import { PORTRAIT_VARIANTS } from '../../app/server/game-data.js';
import {
  defaultReplayPortraitConfig,
  replayPortraitConfig,
  replayPortraitConfigByMushroom
} from '../../web/src/replay-portrait-config.js';

const REQUIRED_FIELDS = ['top', 'insetLeft', 'insetRight', 'tailLeft', 'imagePosition'];

test('[Req 13-E] replay portrait config matches every character portrait variant exactly', () => {
  assert.deepEqual(Object.keys(replayPortraitConfigByMushroom).sort(), Object.keys(PORTRAIT_VARIANTS).sort());
  for (const [mushroomId, variants] of Object.entries(PORTRAIT_VARIANTS)) {
    const config = replayPortraitConfigByMushroom[mushroomId];
    assert.ok(config, `${mushroomId}: missing replay portrait config`);

    assert.deepEqual(Object.keys(config).sort(), variants.map(v => v.id).sort());
    for (const variant of variants) {
      const layout = config[variant.id];
      assert.ok(layout, `${mushroomId}/${variant.id}: missing replay portrait config`);
      for (const field of REQUIRED_FIELDS) {
        assert.equal(typeof layout[field], 'string', `${mushroomId}/${variant.id}: ${field} must be a string`);
        assert.ok(layout[field].length > 0, `${mushroomId}/${variant.id}: ${field} must not be empty`);
      }
      assert.equal(typeof layout.underhang, 'string', `${mushroomId}/${variant.id}: underhang must be a string`);
      assert.ok(layout.underhang.length > 0, `${mushroomId}/${variant.id}: underhang must not be empty`);
      assert.ok(['top', 'bottom'].includes(layout.tailEdge), `${mushroomId}/${variant.id}: tailEdge must be top or bottom`);
      assert.equal(typeof layout.headX, 'number', `${mushroomId}/${variant.id}: headX must be numeric`);
      assert.equal(typeof layout.headY, 'number', `${mushroomId}/${variant.id}: headY must be numeric`);
      assert.ok(layout.headX > 0 && layout.headX < 100, `${mushroomId}/${variant.id}: headX must be a percent inside the portrait`);
      assert.ok(layout.headY > 0 && layout.headY < 100, `${mushroomId}/${variant.id}: headY must be a percent inside the portrait`);
      assert.equal(typeof layout.faceTop, 'number', `${mushroomId}/${variant.id}: faceTop must be numeric`);
      assert.equal(typeof layout.faceBottom, 'number', `${mushroomId}/${variant.id}: faceBottom must be numeric`);
      assert.ok(layout.faceTop >= 0 && layout.faceTop < layout.faceBottom, `${mushroomId}/${variant.id}: faceTop must be before faceBottom`);
      assert.ok(layout.faceBottom < 100, `${mushroomId}/${variant.id}: faceBottom must be inside the portrait`);
    }
  }
});

test('replayPortraitConfig falls back to the character default, then global default', () => {
  assert.equal(replayPortraitConfig('thalla', 'missing'), replayPortraitConfigByMushroom.thalla.default);
  assert.equal(replayPortraitConfig('unknown', 'default'), defaultReplayPortraitConfig);
});

test('[Req 13-E] a dedicated orientation takes priority even when its file is unusable', () => {
  const base = { left: { src: 'base-left' }, right: { src: 'base-right' } };
  const exact = { left: { src: 'exact-left' } };
  const sheets = { kirt: { default: base, 1: exact } };
  const snapshot = { characterId: 'kirt', portraitId: '1' };
  assert.equal(arenaSheetFor(sheets, snapshot, 'left'), exact.left);
  assert.equal(arenaSheetFor(sheets, snapshot, 'right'), base.right);
  exact.left = { src: '' };
  assert.equal(arenaSheetFor(sheets, snapshot, 'left'), exact.left);
  assert.equal(arenaSheetFor(sheets, { ...snapshot, portraitId: 'constructor' }, 'left'), null);
});
