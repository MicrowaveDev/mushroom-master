import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contentVersion } from '../../web/home-field-pilot.js';

test('[Req 15-L] replacement under the same filename invalidates every pilot URL', () => {
  const sheet = readFileSync('web/src/home-field/dev/thalla-draft.png');
  const version = contentVersion('atlas', sheet);
  assert.equal(contentVersion('atlas', sheet), version);
  assert.notEqual(contentVersion('atlas2', sheet), version);
  const flip = bytes => {
    const result = Buffer.from(bytes);
    result[50] ^= 1;
    return result;
  };
  assert.notEqual(contentVersion('atlas', flip(sheet)), version);
  assert.notEqual(contentVersion('atlas', sheet, file => file.endsWith('/grass_base_01.png')
    ? flip(readFileSync(file)) : readFileSync(file)), version);
});
