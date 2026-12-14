import assert from 'node:assert/strict';
import test from 'node:test';
import { FieldSquad } from '../../../web/src/home-field/FieldSquad.js';
import { squadCopy } from '../../../web/src/home-field/squad-copy.js';

for (const lang of ['ru','en']) {
  test('[Req 15-J] keep the active name even without a Classic warning · '+lang, () => {
    const active = { name: { ru:'Тхалла', en:'Thalla' } };
    const labels = squadCopy[lang];
    const note = opts => FieldSquad.computed.note.call({state:{lang}, active, labels, ...opts});
    assert.ok(note({warning:false}).includes(active.name[lang]));
    assert.doesNotMatch(note({warning:false}), /Классика|Classic/);
    assert.match(note({warning:true}), /Классика|Classic/);
    assert.ok(note({warning:true}).includes(active.name[lang]));
    assert.equal(note({current:true}), labels.hint);
  });
}
