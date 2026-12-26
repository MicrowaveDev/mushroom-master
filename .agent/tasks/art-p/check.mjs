import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readPngRgba } from '../../../app/scripts/lib/bitmap-image-toolkit.js';
import { batch, grass, json, sha, verify, workspace } from '../art-0/batch.js';

const root = '.agent/tasks/art-p/raw/';
const hash = file => sha(fs.readFileSync(file));
const rows = batch(undefined,json(root+'estate-props.json'));
assert.deepEqual(rows,json(root+'batch.json'));
verify(workspace+'/manifests/estate-props.json',hash(root+'estate-props.json'));
verify(workspace+'/raw/home-base/oyster_bench.json',hash(root+'oyster_bench.json'));
const results = {};
for (const [phase,kind,id] of [['base-4','pair','mushroom_lantern'],['base-7','bench','oyster_bench']]) {
  const file = root+phase+'.json', m=json(file);
  assert.deepEqual(m.ids,['mushroom_house',id]);
  assert.equal(m.entries.length,2);
  for (const e of m.entries) {
    const row=rows[e.id];
    assert.deepEqual(e.rawSource,{path:row.source,sha256:row.sourceHash});
    assert.deepEqual(e.candidateOutput,{path:row.file,sha256:row.sha256});
  }
  for(const p of [...m.previews,...m.reviewEvidence]) {
    const base=path.basename(p.path);
    const shot=base.includes('contact-sheet')?'cutouts':(base.includes('mobile')?'390-':'1440-')+kind;
    verify(root+shot+path.extname(base),p.sha256);
  }
  const frames=[];
  for(const width of [348,390,1440]) {
    const key=root+width+'-'+kind, meta=json(key+'.json');
    verify(key+'.png',meta.screenshotHash);
    assert.deepEqual(meta.brokenImages,[]);
    assert.deepEqual(meta.rawStatusTokens,[]);
    assert.equal(meta.overflowX,false);
    for(const asset of [...grass,...m.ids]) assert.equal(meta.loaded[asset],rows[asset].sha256);
    const [house,prop]=meta.boxes;
    const clearance=house.left-prop.left-prop.width;
    assert.ok(clearance>3);
    if(width===348 && kind==='bench') assert.ok(prop.width<=47 && prop.height<=34);
    assert.ok(Math.abs(prop.width/prop.height-rows[id].crop[2]/rows[id].crop[3])<1e-10);
    frames.push({frame:key+'.png',width:prop.width,height:prop.height,clearance});
  }
  results[phase]={file,sha256:hash(file),key:m.candidateEvidenceKey,frames};
}
for(const dpr of [1,2]) for(const scale of [1,2,4]) {
  const name=root+'dpr'+dpr+'-'+scale+'x', m=json(name+'.json');
  verify(name+'.png',m.sha256);
  assert.deepEqual(m.buffer,m.css.map(n=>n*dpr));
  assert.deepEqual(m.inputs,['mushroom_house','mushroom_lantern','mushroom_lantern','oyster_bench'].map(id=>rows[id].sha256));
}
const alpha={};
for(const [id,row] of Object.entries(rows).filter(([,r])=>r.side)) {
  const {width,height,rgba}=readPngRgba(row.source);
  const bins=[0,0,0,0];
  for(let i=3;i<rgba.length;i+=4) {
    const a=rgba[i];
    bins[a===0?0:a<8?1:a===255?3:2]++;
  }
  assert.ok(bins[0] && bins[2]);
  alpha[id]={width,height,zero:bins[0],near:bins[1],intermediate:bins[2],opaque:bins[3]};
}
const {rgba}=readPngRgba(rows.oyster_bench.file);
const notch=[];
for(let y=184;y<192;y++) notch.push(rgba[(y*256+107)*4+3]);
assert.ok(notch[0]>16 && notch.slice(1).every(a=>a<=16));
console.log(JSON.stringify({results,alpha,notchAtX107Y184to191:notch},null,2));
