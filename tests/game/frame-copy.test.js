import test from 'node:test';
import assert from 'node:assert/strict';
import { framePrice } from '../../web/src/home-field/frame-copy.js';

test('[Req 14-I] preview and confirmation use localized Spore amounts', () => {
  for (const [amount, word] of [
    [0, 'спор'], [1, 'спора'], [2, 'споры'], [4, 'споры'], [5, 'спор'],
    [11, 'спор'], [12, 'спор'], [14, 'спор'], [21, 'спора'], [22, 'споры'], [111, 'спор']
  ]) {
    assert.equal(framePrice(amount, 'ru'), amount + ' ' + word);
    assert.equal(framePrice(amount, 'en'), amount + ' Spore');
  }
});
