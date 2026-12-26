import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { batch, grass, json, latest, verify, workspace } from './batch.js';

const root = process.argv[2] || '.agent/tasks/art-0/raw';
const env = process.env;
const rows = batch(env.ESTATE_GRASS && json(env.ESTATE_GRASS), env.ESTATE_PROPS && json(env.ESTATE_PROPS));
assert.deepEqual(json(root + '/batch.json'), rows);
const review = workspace + '/review';
const copy = (from, to) => fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
const ids = Object.keys(rows).filter(id => !grass.includes(id));
const kind = rows.oyster_bench ? 'bench' : 'pair';
for (const width of [348,390,1440]) {
  const name = root + '/' + width + '-' + kind;
  const meta = json(name + '.json');
  verify(name + '.png', meta.screenshotHash);
  for (const id of [...grass, 'mushroom_house', kind === 'bench' ? 'oyster_bench' : 'mushroom_lantern'])
    assert.equal(meta.loaded[id], rows[id].sha256);
}
assert.deepEqual(fs.readdirSync(review).filter(f => /\.(json|png)$/.test(f)), [], 'Archive earlier review files first');
for (const [width, label] of [[390,'mobile'], [1440,'desktop']])
  for (const ext of ['png','json'])
    copy(root + '/' + width + '-' + kind + '.' + ext, review + '/home-field-candidate-' + label + '-clean.' + ext);
copy(root + '/cutouts.png', review + '/contact-sheet.png');
execFileSync('npm', ['run', 'game:home-field:candidate-evidence'], {
  stdio: 'inherit',
  env: { ...env, HOME_FIELD_CANDIDATE_ROOT: latest, HOME_FIELD_ASSETS_PATH: root + '/assets.json',
    HOME_FIELD_CANDIDATE_IDS: ids.filter(id => kind !== 'bench' || id !== 'mushroom_lantern').join(',') }
});
const file = review + '/candidate-evidence.manifest.json';
const report = json(file);
for (const item of report.entries) {
  assert.equal(item.rawSource.sha256, rows[item.id].sourceHash);
  assert.equal(item.candidateOutput.sha256, rows[item.id].sha256);
}
assert.equal(report.previews.length, 4);
copy(file, root + '/candidate-evidence.manifest.json');
