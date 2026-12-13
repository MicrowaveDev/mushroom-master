import assert from 'node:assert/strict';
import { fieldCamera } from '../../../web/src/home-field/camera.js';
import map from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { firstHit } from '../../../web/src/home-field/navigation/routes.js';
import { inside } from '../../../app/shared/home-field/geometry.js';

const bounds = map.walkBounds;
for (const [width,height,x,y,bottom] of [
  [390,844,6,116,108], [1440,900,6,132,60], [320,568,6,116,108],
  [480,320,6,56,54], [568,320,6,109,74], [568,320,6,69,60], [844,390,32,89,80], [390,710,28,136,127]
]) {
  const area = {x,y,width:width-2*x,height:height-y-bottom};
  const view = fieldCamera(width,height,area,map);
  let maxError = 0;
  function check(p) {
    const screen = view.project(p);
    const q = view.fromClient({clientX:7+screen.x*0.9,clientY:3+screen.y*0.9},
      {left:7,top:3,width:width*0.9,height:height*0.9});
    maxError = Math.max(maxError, Math.hypot(q.x-p.x,q.y-p.y));
    assert.ok(Math.abs(screen.y - (view.origin.y + view.worldY(p.y)*view.zoom)) < 1e-8);
    return screen;
  }
  let previous = y;
  for (let j=bounds.y; j<=bounds.y+bounds.h; j++) {
    const p = check({x:bounds.x,y:j});
    assert.ok(p.x >= x && p.y > previous && p.y < y+area.height);
    previous=p.y;
  }
  for (const r of [...map.collision,...map.hotspots.map(h=>h.rect)]) {
    check(r);
    check({x:r.x+r.w,y:r.y+r.h});
  }
  for (const gate of map.hotspots) {
    const art = map.layers.find(l=>l.id==='objects').objects.find(o=>o.hotspotId===gate.id);
    const solid = map.collision.find(c=>c.id===gate.id);
    assert.ok(inside(art,solid) && inside(gate.approach,gate.rect));
    assert.equal(check(art).x,check(gate.approach).x);
    assert.ok(check(gate.approach).y > check({x:solid.x,y:solid.y+solid.h}).y);
    assert.ok(firstHit(map,map.spawn,gate.approach)>1);
  }
  assert.ok(maxError<1e-8);
  console.log({width,height,depth:previous-check(bounds).y,maxError});
}
