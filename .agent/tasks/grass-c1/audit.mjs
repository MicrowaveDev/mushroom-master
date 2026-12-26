import { readFileSync as read, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { decodePngBuffer } from '@microwavedev/backpack-game-core/tooling/image';

const raw = import.meta.dirname + '/raw/';
const hash = data => createHash('sha256').update(data).digest('hex');
const json = file => JSON.parse(read(file));
const selection = process.argv[2] || '.agent/home-field-workspace/home-base-review/grass-c1-reference';
const choice = json(selection+'/selected.json');
const ref = read(selection+'/frames/d-390-start.png');
const source = read(selection+'/raw/d.png');
const local = read('.agent/home-field-workspace/candidates/grass-c1/latest/d.png');
const sha = hash(local);
assert.equal(choice.id,'C1');
assert.equal(sha,'569022950c046561fad39bed30e2fcebfab4999fd31b8892dd1f273be0d33aa8');
assert.equal(hash(source),sha);
assert.equal(choice.art.sha256,sha);
assert.equal(hash(decodePngBuffer(source).rgba),choice.art.rgbaSha256);
assert.equal(hash(ref),'031c962f8ba78c34fb4c49886a9c612ab6e8033b1a36e6971ca46a3e2c7d7cd0');
assert.equal(choice.frameSha256,hash(ref));
const report = { sha, start:hash(ref), rgba:choice.art.rgbaSha256, builds:{}, runs:{} };
for (const name of ['base12-normal','closed-pilot']) {
  const dist = 'tmp/'+name+'/dist/';
  const files = readdirSync(dist,{recursive:true}).filter(f=>statSync(dist+f).isFile());
  const forbidden = /__estate__|estateFiles|grass-c1|#c79d6041|#be915b26|#f3d7955e|#75452350|#102f34bf|\bd\.png\b/i;
  const inline = local.toString('base64').slice(100,300);
  for (const f of files) {
    const bytes = read(dist+f);
    assert.doesNotMatch(f,forbidden);
    assert.notEqual(hash(bytes),sha,f);
    assert.ok(!bytes.includes(local) && !bytes.includes(sha) && !bytes.includes(inline),f);
    if (/\.(css|js|json|map|html)$/.test(f)) assert.ok(!forbidden.test(bytes.toString()),f);
  }
  assert.ok(files.includes('index.html'));
  report.builds[name] = files.length;
}
const reference = decodePngBuffer(ref).rgba;
for (const run of ['before','after']) {
  const frames = report.runs[run] = {};
  const root = raw+run+'/';
  for (const width of [348,390,1440]) {
    const data = json(root+width+'.json');
    assert.equal(data.rgba,run==='after'?report.rgba:null);
    assert.deepEqual(data.loaded,run==='after'?[sha,sha]:[]);
    const stats = data.pan.dt.slice(1).sort((a,b)=>a-b);
    const summary = frames[width] = { ready:Math.round(data.readyMs), medianMs: +stats[29].toFixed(2),
      p95Ms: +stats[56].toFixed(2), panError: data.pan.worst, shots:{} };
    for (const [mode,frame] of Object.entries(data.frames)) {
      const file = width+'-'+mode+'.png';
      assert.equal(hash(read(root+file)),frame.sha256);
      summary.shots[file] = frame.sha256;
    }
  }
  const pixels = decodePngBuffer(read(root+'390-start.png')).rgba;
  // Exclude the HUD, captions, movement hint and the deliberately fixed shadows.
  function compare(x,y,w,h) {
    let sum=0, near=0;
    for (let r=y;r<y+h;r++) for (let c=x;c<x+w;c++) {
      const i=(r*390+c)*4;
      let worst=0;
      for (let j=i;j<i+3;j++) {
        const d=Math.abs(reference[j]-pixels[j]);
        sum+=d;
        worst=Math.max(worst,d);
      }
      if (worst<=5) near++;
    }
    const mae=sum/(3*w*h);
    if (run==='after') assert.ok(mae<1.5 && near>0.99*w*h);
    return { x,y,w,h,mae,near };
  }
  frames.fork = compare(40,285,310,210);
  frames.trail = compare(34,648,330,43);
}
for (const width of [348,375,390,1280,1440]) {
  const proof = json(raw+'verify/'+width+'-proof.json');
  assert.equal(proof.loaded['d.png'],sha);
  assert.equal(Object.keys(proof.loaded).length,12);
}
assert.match(read(raw+'fallback.log','utf8'),/Using the original grass tiles.*grass-c1\/latest\/d.png/);
console.log(JSON.stringify(report,null,2));
