import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { sample } from './qa-sample.js';
import { openScenes, publish, hash, sceneKey, transaction, promote } from '../../app/scripts/lib/scenes.js';
import { inventory, changes } from './qa-boundaries.js';

const requiresCompare = { skip: !fs.existsSync(new URL('../../../app-master/compare.js', import.meta.url)) };

function setup(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scene-')));
  fs.mkdirSync(path.join(root,'.agent/cache'), { recursive: true });
  const db = openScenes(root);
  t.after(() => { db.close(); fs.rmSync(root, { recursive: true }); });
  return { db, root };
}

test('ten passes keep two keys, reuse identical images and roll back interrupted switches', t => {
  const {db, root} = setup(t);
  const read = db.prepare('SELECT seq, meta, png FROM scenes JOIN images USING(sha) ORDER BY key');
  for (let seq = 1; seq <= 10; seq++) {
    for (const name of ['hero.png','arena.png']) publish(db, ...sample(seq, seq % 2, name));
    assert.equal(read.all().length,2);
    assert.equal(db.prepare('SELECT count(*) n FROM images').get().n,1);
    if ([1,10].includes(seq)) console.log('latest',seq,fs.statSync(path.join(root,'.agent/cache/scenes.sqlite')).size);
  }
  const reader = openScenes(root);
  t.after(() => reader.close());
  assert.throws(() => transaction(db, () => {
    db.exec('DELETE FROM scenes');
    assert.equal(reader.prepare('SELECT count(*) n FROM scenes').get().n,2);
    throw Error('abort');
  }), /abort/);
  assert.equal(publish(db, ...sample(9,8)),false);
  publish(db, ...sample(11));
  assert.equal(db.prepare('SELECT max(seq) n FROM scenes').get().n,11);
  for (const {meta,png} of read.all()) assert.equal(hash(png),JSON.parse(meta).sha);
  const [meta,png] = sample(12);
  for (const patch of [{rawStatusTokens:['active']}, {sha:'bad'}, {overflowX:true}, {brokenImages:['x']}, {key:'wrong'}, {schema:0}])
    assert.throws(() => publish(db, {...meta,...patch},png));
  assert.throws(() => publish(db, {...meta,sha:hash('invalid')},Buffer.from('invalid')));
  assert.equal(db.prepare('SELECT max(seq) n FROM scenes').get().n,11);
});

test('only confirmed successful retries promote, paths and external writes are checked', t => {
  const {db,root} = setup(t);
  const [meta,png] = sample(1);
  const dir = '.agent/cache/runs/' + meta.run;
  const leaf = dir + '/raw/case-1-0/';
  fs.mkdirSync(path.join(root,leaf),{recursive:true});
  const files = {};
  for (const [file,bytes] of [['hero.png',png],['hero.json',JSON.stringify(meta)]]) {
    files[leaf+file] = hash(bytes);
    fs.writeFileSync(path.join(root,leaf,file),bytes);
  }
  const seal = () => hash(fs.readFileSync(path.join(root,dir,'manifest.json')));
  for (const result of ['failed','interrupted','unconfirmed','passed']) {
    fs.writeFileSync(path.join(root,dir,'manifest.json'), JSON.stringify({result,files,sequence:1,run:meta.run,revision:meta.revision}));
    promote(db,root,meta.run,1,new Set([result === 'passed' ? 'case-0-0' : 'case-1-0']), seal());
    assert.equal(db.prepare('SELECT count(*) n FROM scenes').get().n,0);
  }
  assert.throws(() => promote(db,root,meta.run,1,new Set(['case-1-0']),'bad'), /seal/);
  const promoteRetry = () => promote(db,root,meta.run,1,new Set(['case-1-0']), seal());
  fs.writeFileSync(path.join(root,leaf,'hero.png'),'bad');
  promoteRetry();
  assert.equal(db.prepare('SELECT count(*) n FROM scenes').get().n,0);
  fs.writeFileSync(path.join(root,leaf,'hero.png'),png);
  db.exec('PRAGMA query_only=ON');
  assert.throws(promoteRetry, /readonly/);
  db.exec('PRAGMA query_only=OFF');
  promoteRetry();
  assert.equal(db.prepare('SELECT count(*) n FROM scenes').get().n,1);
  assert.throws(() => promote(db,root,'../bad',1,new Set()));
  fs.symlinkSync(path.join(root,leaf,'hero.png'),path.join(root,'.agent/cache/scenes.sqlite-wal'));
  assert.throws(() => openScenes(root), /Unsafe/);
  const before = inventory(root);
  fs.mkdirSync(path.join(root,'web/public'),{recursive:true});
  fs.writeFileSync(path.join(root,'web/public/leak'),'x');
  assert.deepEqual(changes(before,inventory(root),'test'),['test · web/public/leak']);
});

test('only stopped private runtimes are reclaimed, unexpected files survive', async t => {
  const { root } = setup(t);
  const { reapRuntime } = await import('./qa-runtime.js');
  const dir = path.join(root,'.agent/cache/runtime','b'.repeat(32));
  fs.mkdirSync(dir,{recursive:true});
  const {dev,ino} = fs.statSync(dir);
  const record = pid => fs.writeFileSync(path.join(dir,'owner.json'),
    JSON.stringify({pid,runner:pid,dir,dev,ino,task:'playwright'}));
  record(process.pid);
  reapRuntime(root);
  const before = inventory(root);
  record(2147483646);
  fs.writeFileSync(path.join(dir,'other'),'x');
  assert.match(changes(before,inventory(root),'leak')[0], /other/);
  reapRuntime(root);
  fs.unlinkSync(path.join(dir,'other'));
  reapRuntime(root);
  assert.equal(fs.existsSync(dir),false);
});

test('owner selection pins exactly one pair and updates the diff transactionally', requiresCompare, async t => {
  const { approve, images, listScenes } = await import('../../app/scripts/lib/scenes.js');
  const {db} = setup(t);
  const [meta,png] = sample(1);
  publish(db,meta,png);
  const row = () => listScenes(db)[0];
  assert.equal(row().result.reason,'missing-baseline');
  assert.throws(() => approve(db,meta.key,'old',meta.sha));
  approve(db,meta.key,meta.run,meta.sha);
  assert.equal(row().result.ok,true);
  assert.equal(images(db,row()).diff,null);
  publish(db,...sample(2,1));
  assert.equal(row().result.changed,1);
  const changed = row();
  assert.ok(images(db,changed).diff);
  assert.throws(() => approve(db,meta.key,meta.run,meta.sha));
  publish(db,...sample(3,0,'hero.png',3));
  assert.equal(row().result.reason,'size');
  assert.equal(images(db,row()).diff,null);
  assert.throws(() => images(db,changed));
  publish(db,...sample(4,1));
  approve(db,meta.key,meta.run,changed.sha);
  assert.equal(images(db,row()).diff,null);
  publish(db,...sample(5));
  assert.equal(row().result.changed,1);
  db.exec("UPDATE baselines SET meta='{}'");
  publish(db,...sample(6));
  assert.equal(row().result.reason,'comparison-error');
  assert.equal(images(db,row()).diff,null);
});

test('same bytes with a new run or baseline invalidate a pending review', async t => {
  const { approve, images, listScenes } = await import('../../app/scripts/lib/scenes.js');
  const {db} = setup(t);
  const [meta,png] = sample(1);
  publish(db,meta,png);
  approve(db,meta.key,meta.run,meta.sha);
  const [first] = listScenes(db);
  const next = {...meta,seq:2,run:'b'.repeat(32),revision:'2'.repeat(40)};
  publish(db,next,png);
  assert.throws(() => images(db,first), /Reopen/);
  const [second] = listScenes(db);
  approve(db,next.key,next.run,next.sha);
  assert.throws(() => images(db,second), /Reopen/);
});

test('retirement is limited to the complete journey matrix, including conditions', async () => {
  const { retiredScenes, catalog } = await import('./qa-matrix.js');
  const conditions = {...catalog[0],scenario:'solo-journey'};
  const rows = [conditions,{...conditions,width:123},{...conditions,fixture:'old'},
    {...conditions,scenario:'another'},{...conditions,renderer:'unsupported'},
    {...conditions,flags:{...conditions.flags,roots:false}}];
  assert.deepEqual(retiredScenes(rows.map((conditions,key) => ({conditions,key}))),[1,2,4,5]);
});

test('same PNG name in two scenarios and different server modes can be selected independently', async () => {
  const { fieldFlags, selected } = await import('./qa-conditions.js');
  const conditions = {state:'step.png',scenario:'hero', ...fieldFlags({})};
  const key = sceneKey(conditions);
  assert.ok(selected('step.png', key, key));
  for (const patch of [{scenario:'road'}, ...[
    {HOME_FIELD_G2:'false'}, {HOME_BASE_PILOT:'1'}, {HOME_FIELD_RENDERER:'static'},
    {HOME_FIELD_ENABLED:'false'}, {HOME_FIELD_FORCE_FALLBACK:'true'}
  ].map(fieldFlags)]) {
    const other = sceneKey({...conditions,...patch});
    assert.notEqual(key,other);
    assert.equal(selected('step.png',other,key),false);
  }
});

test('capture flags follow previous, forced and restored Home on the same page', async () => {
  const { fieldFlags, overrideField } = await import('./qa-conditions.js');
  const page = {};
  const config = { enabled: true, roots: true, renderer: 'phaser' };
  overrideField(page, config, { roots: false, enabled: false });
  assert.deepEqual(fieldFlags({}, page).flags, { enabled: false, roots: false, pilot: false, fallback: false });
  assert.equal(config.roots, undefined);
  assert.equal(fieldFlags({}, {}).flags.roots, true);
  overrideField(page, config, { enabled: true, roots: true, forceFallback: true });
  assert.deepEqual(fieldFlags({}, page).flags, { enabled: true, roots: true, pilot: false, fallback: true });
  overrideField(page, config, { forceFallback: false });
  assert.deepEqual(fieldFlags({}, page), fieldFlags({}));
});
