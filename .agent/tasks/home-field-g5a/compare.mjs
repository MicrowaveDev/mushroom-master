import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fieldCamera } from '../../../web/src/home-field/camera.js';
import { clearing } from '../../../web/src/home-field/clearing.js';
import map from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };

const base = execFileSync('git', ['show', 'a05649e1a997d50f7e6fa2d38d557e4f16c9cd6d:web/src/home-field/clearing.js']);
const old = await import('data:text/javascript;base64,' + base.toString('base64'));
const objects = map.layers.find(l => l.id === 'objects').objects;
function trace(draw, width, height, missing) {
  const commands = [];
  const ctx = new Proxy({}, {
    get: (_, op) => (...args) => {
      commands.push([op, ...args]);
      if (op === 'createRadialGradient') return { addColorStop: (...a) => commands.push(['stop', ...a]) };
    },
    set: (_, op, value) => { commands.push([op, value]); return true; }
  });
  const layer = new Proxy({}, { get: () => () => layer });
  const scene = {
    add: { image: () => layer },
    textures: {
      exists: id => !missing || id !== 'bush_cluster_dark_01',
      get: id => ({ getSourceImage: () => id }),
      createCanvas: (id, width, height) => ({ width, height, getContext: () => ctx, refresh() {} })
    }
  };
  const view = fieldCamera(width, height, { x: 12, y: 70, width: width - 24, height: height - 160 }, map);
  draw(scene, map, objects)(width, height, view);
  const angles = [];
  let index = 0;
  const other = commands.filter(([op, angle], i) => {
    if (op !== 'drawImage') return true;
    if (index++ % 12 < 6) return true;
    assert.equal(commands[i-2][0], 'rotate');
    angles.push(commands[i-2][1]);
    for (const j of [i-3, i-2]) commands[j].splice(1);
    return false;
  });
  assert.equal(index, missing ? 0 : 48);
  return { angles, sha: createHash('sha256').update(JSON.stringify(other)).digest('hex') };
}
for (const [w,h] of [[390,844],[1440,900],[568,320]]) for (const missing of [false,true]) {
  const before = trace(old.clearing,w,h,missing);
  const after = trace(clearing,w,h,missing);
  assert.equal(before.sha,after.sha);
  assert.equal(after.angles.length, missing ? 0 : 24);
  assert(before.angles.every(a => a < -0.96));
  assert(after.angles.every(a => Math.abs(a) <= 0.14));
  console.log({w,h,missing, upright: after.angles.length, unchangedCommands:after.sha});
}
