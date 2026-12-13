import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { firstHit } from '../../../web/src/home-field/navigation/routes.js';
import { inside } from '../../../app/shared/home-field/geometry.js';
import map from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import registry from '../../../app/shared/home-field/home-field-assets.json' with { type: 'json' };

const terrain = map.layers.find(l => l.id === 'terrain').tiles;
const objects = map.layers.find(l => l.id === 'objects').objects;
const ids = new Set([...terrain, ...objects].map(o => o.assetId));
for (const id of ids) {
  const asset = registry.assets.find(a => a.id === id);
  assert.equal(asset.status, 'approved');
  console.log(id, asset.status, createHash('sha256').update(readFileSync('web/public' + asset.publicPath)).digest('hex'));
}
for (const gate of map.hotspots) {
  const { approach } = gate;
  const door = objects.find(o => o.hotspotId === gate.id);
  assert.equal(door.x, approach.x);
  assert(inside(approach, gate.rect));
  assert(firstHit(map, map.spawn, approach) > 1);
  assert(firstHit(map, approach, door) < 1);
  for (const other of map.hotspots.filter(o => o !== gate)) assert(!inside(approach, other.rect));
  console.log(gate.id, 'open approach, blocked beyond, distinct trigger PASS');
}
