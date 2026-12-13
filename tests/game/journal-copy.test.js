import test from 'node:test';
import assert from 'node:assert/strict';
import { journalCopy } from '../../web/src/home-field/journal-copy.js';

test('[Req 9-F] Journal uses the count for both total and remaining rank points', () => {
  const ru = journalCopy('ru');
  const en = journalCopy('en');
  for (const [count, word] of [
    [0, 'очков'], [1, 'очко'], [2, 'очка'], [5, 'очков'], [11, 'очков'],
    [12, 'очков'], [14, 'очков'], [21, 'очко'], [24, 'очка'], [111, 'очков']
  ]) {
    const label = count + ' ' + word;
    assert.equal(ru.points(count), label);
    assert.equal(ru.next(count, 'Серебро'), 'До ранга «Серебро» — ' + label);
    const english = count === 1 ? '1 point' : count + ' points';
    assert.equal(en.points(count), english);
    assert.equal(en.next(count, 'Silver'), english + ' to Silver');
  }
});
