import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readPngRgba} from '../../../app/scripts/lib/bitmap-image-toolkit.js';
const root='.agent/home-field-workspace/candidates/art-q-v1/latest/';
const dir='.agent/tasks/art-q/raw/';
const metrics=JSON.parse(fs.readFileSync(root+'metrics.json'));
const sha=path=>createHash('sha256').update(fs.readFileSync(path)).digest('hex');
for(const id of ['A','B','B128','B192','C','D','house','lamp']){
  const m=metrics[id],prop=['house','lamp'].includes(id);
  assert.equal(sha(m.file),m.sourceHash);
  assert.equal(sha(root+id+'.png'),m.sha256);
  if(['C','D','house','lamp'].includes(id)){
    const provenance=JSON.parse(fs.readFileSync(m.file.replace('.png','.json')));
    assert.equal(provenance.transparent_background,true);
    assert.ok(Object.values(provenance.sha256).includes(m.sourceHash));
    assert.ok(m.originalSoft>0);
  }
  assert.equal(m.frames.length,prop?1:32);
  for(const f of [...m.cells,...m.frames]){
    assert.ok(f.h>0 && f.w>0 && !f.edge && !f.magenta,id);
  }
  const {width:w,rgba:p}=readPngRgba(root+id+'.png');
  let edge=0,bright=0,soft=0;
  for(let i=0;i<p.length;i+=4){
    const a=p[i+3];
    if(a>0 && a<255)soft++;
    if(a<128)continue;
    if([4,-4,w*4,-w*4].some(d=>p[i+d+3]<128)){
      edge++;
      if(p[i]>=245 && p[i+1]>=220 && p[i+2]>=195)bright++;
    }
  }
  if(id!=='A')assert.ok(soft>0);
  console.log(id, 'bright/edge',bright,edge,'soft',soft,'sole range',Math.min(...m.frames.map(f=>f.b)),Math.max(...m.frames.map(f=>f.b)));
}
for(const size of ['390-1','390-2','1440-1']){
  const meta=JSON.parse(fs.readFileSync(dir+size+'.json'));
  assert.equal(meta.poses.length,24);
  for(const id of ['A','B','B128','B192','C','D','B128-props','C-props']){
    const report=JSON.parse(fs.readFileSync(dir+size+'-'+id+'.json'));
    assert.equal(report.overflowX,false);assert.deepEqual(report.brokenImages,[]);
    assert.deepEqual(report.rawStatusTokens,[]);
  }
}
const motion=JSON.parse(fs.readFileSync(dir+'walk-C.json'));
assert.ok(motion.some(f=>f[4]) && motion.some(f=>f[1]===27));
for(const n of [0,8,16,24])assert.ok(motion.some(f=>f[1]>=n+2 && f[1]<n+8));
console.log('Verified sources, crops, screenshots, movement and blink timer. Inspect bright edge alerts visually.');
