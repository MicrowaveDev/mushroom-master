import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decodePngBuffer } from '@microwavedev/backpack-game-core/tooling/image';
import field from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { estateMap } from '../../../web/src/home-field/estate.js';
import { fieldCamera } from '../../../web/src/home-field/camera.js';
import { paintGlade } from '../../../web/src/home-field/glade.js';
import { grass } from '../../../web/src/home-field/base/grass.js';

// [Req 15-B2] Inspect the actual calls to the shadow painter at 390×844.
// For edge shrubs also match the destination rectangle of the following draw.
const map = estateMap(field);
const view = fieldCamera(390,844,{x:14,y:60,width:362,height:643},map);
const objects = map.layers.find(l=>l.id==='objects').objects;
const margins = {
  bush_cluster_dark_01: .12, bush_cluster_light_01: .17, fallen_branch_mycelium: .25,
  mushroom_cluster_small_amber: .19, mushroom_cluster_small_violet: .18,
  mushroom_cap_red_spotted: .14, leaf_sprout_01: .24
};
const samples = {};
const placements = [];
const noop = () => {};
const ctx = {
  moveTo: noop, lineTo: noop, quadraticCurveTo: noop,
  save: noop, restore: noop, translate: noop, scale: noop, beginPath: noop, ellipse: noop, fill: noop,
  drawImage(id,x,y,w,h) { placements.push([id,x+w/2,y+h,w]); }
};
const textures = {
  exists: id=>id in margins,
  get: id=>({ getSourceImage: ()=>id })
};
function capture(style) {
  placements.length = 0;
  const shadows = [];
  function pool(...args) {
    if (args[4].startsWith('#10241b')) shadows.push(args);
  }
  paintGlade({textures},map,objects,view,ctx,pool,style);
  return shadows;
}
const shadows = capture(grass);
assert.deepEqual(capture(undefined),shadows);
const shrubs = placements.length;
const props = objects.filter(o=>o.size);
for (const {assetId,x,y,size} of props) placements.push([assetId,x,view.worldY(y),size]);
for (const [id,x,y,w] of placements) {
  const pools = shadows.splice(0,id==='fallen_branch_mycelium'?2:1);
  const scale = w/256;
  const bytes = readFileSync('web/public/home-field/props/'+id+'.png');
  const { width,height,rgba } = decodePngBuffer(bytes);
  assert.deepEqual([width,height],[256,256]);
  const edge = Array.from({length:256},(_,i)=>{
    let j=256;
    while (j && rgba[(256*(j-1)+i)*4+3]<192) j--;
    return j;
  });
  const report = samples[id] ??= {
    sha256:createHash('sha256').update(bytes).digest('hex'),
    bottom: Math.max(...edge), old: 256*(1-margins[id]), contacts: [], instances: 0
  };
  report.instances++;
  assert.equal(pools.length,id==='fallen_branch_mycelium'?2:1);
  const contacts = pools.map(([cx,cy,rx,ry,tint])=>{
    assert.ok(Math.abs(cx-x)<w/4);
    const u = Math.round(128+(cx-x)/scale);
    const v = Math.round(256+(cy-y)/scale);
    const inset = edge[u]-v;
    assert.ok(inset>=1 && inset<=5, id+' '+inset);
    assert.ok(ry/scale<=16.01 && ry>scale*inset);
    if (id.startsWith('mushroom_')) assert.ok(parseInt(tint.slice(-2),16)<=64);
    return { x:u, y:v, edge:edge[u], inset, rx:Math.round(rx/scale), ry:Math.round(ry/scale) };
  });
  if (contacts.length===2) assert.ok(contacts[0].y>contacts[1].y);
  if (!report.contacts.length) report.contacts=contacts;
  assert.deepEqual(report.contacts,contacts);
}
assert.equal(shadows.length,0);
assert.ok(shrubs>=21);
assert.equal(Object.keys(samples).length,7);
console.log(JSON.stringify({props:props.length,shrubsIncludingTreeFallback:shrubs,samples}, null, 2));
