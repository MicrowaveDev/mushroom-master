import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { boundaryScope, inventory, watchBoundaries } from './qa-boundaries.js';

const run = 'a'.repeat(32);
const local = { run, strict: false };
const runtime = '.agent/cache/runtime/' + run;

function setup(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qa-bounds-')));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (name, value = 'data') => {
    const file = path.join(root,name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, value);
  };
  const dir = path.join(root,runtime);
  write(runtime + '/game.sqlite');
  const {dev,ino} = fs.statSync(dir);
  write(runtime + '/owner.json', JSON.stringify({dir,dev,ino,pid:process.pid}));
  return {root,write};
}

test('local workspace changes warn once while CI and product paths stay strict', t => {
  const {root,write} = setup(t);
  const shared = ['tmp/frame/raw.png','.agent/tasks/another/log','.agent/home-field-workspace/source.png',
    '.agent/art-archive/manifest.json'];
  const protectedFiles = ['web/public/leak','web/dist/leak','tmp/playwright-' + 'b'.repeat(36) + '/leak'];
  for (const file of [...shared,...protectedFiles]) write(file);
  const snapshot = inventory(root,local);
  assert.deepEqual([...snapshot.keys()].sort(), [...protectedFiles].sort());
  const ci = inventory(root,{run,strict:true});
  for (const file of [...shared,...protectedFiles]) assert.ok(ci.has(file));
  const watchers = {};
  t.mock.method(fs,'watch',(dir,options,callback) => {
    watchers[path.basename(dir)] = callback;
    return {close() {}};
  });
  const warnings = t.mock.method(console,'warn',() => {});
  let checks = 0;
  const stop = watchBoundaries(() => checks++,root,local);
  watchers.tmp('rename','frame/new.png');
  watchers.tmp('change','frame/new.png');
  assert.equal(warnings.mock.callCount(),1);
  assert.equal(checks,0);
  watchers.web('change','public/leak');
  assert.equal(checks,1);
  stop();
});

test('local checks isolate runtimes and detect invalid owners, unexpected files and linked databases', t => {
  const {root,write} = setup(t);
  const other = '.agent/cache/runtime/' + 'b'.repeat(32) + '/other';
  write(other);
  assert.equal(boundaryScope(other,local),'shared');
  assert.equal(boundaryScope(other,{run,strict:true}),'protected');
  assert.equal(inventory(root,local).size,0);
  write(runtime + '/other');
  fs.symlinkSync('game.sqlite',path.join(root,runtime,'game.sqlite-wal'));
  const current = inventory(root,local);
  assert.ok(current.has(runtime + '/game.sqlite-wal'));
  assert.ok(current.has(runtime + '/other'));
  write(runtime + '/owner.json','{}');
  const warning = t.mock.method(console,'warn',() => {});
  assert.ok(inventory(root,local).has(runtime + '/owner.json'));
  assert.match(warning.mock.calls[0].arguments[0],/Invalid QA runtime owner/);
});

test('a disappearing SQLite journal does not reclassify the owned database as a leak', t => {
  const {root,write} = setup(t);
  const journal = runtime + '/game.sqlite-journal';
  write(journal);
  const read = fs.readdirSync;
  t.mock.method(fs,'readdirSync',(dir,...args) => {
    const entries = read(dir,...args);
    if (path.resolve(dir) === path.join(root,runtime)) fs.unlinkSync(path.join(root,journal));
    return entries;
  });
  assert.equal(inventory(root,local).size,0);
  assert.equal(fs.existsSync(path.join(root,journal)),false);
});
