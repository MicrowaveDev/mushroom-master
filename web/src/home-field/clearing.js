import { paintRoots } from './rootsArt.js';
import { paintGlade } from './glade.js';

// One scene-owned light/shade texture, repainted only on layout. Work in CSS
// pixels so dapple, grass and the worn tracks share the camera's projection.
export function clearing(scene, map, objects) {
  const key = 'clearing';
  const texture = scene.textures.createCanvas(key, 896, 896);
  const ctx = texture.getContext();
  const layer = scene.add.image(0, 0, key).setOrigin(0).setName(key);
  const foliage = objects.filter(o => o.id.startsWith('bush_dark') && scene.textures.exists(o.assetId));

  function pool(x, y, w, h, color, shoulder) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, color);
    if (shoulder) light.addColorStop(0.58, shoulder);
    light.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  return (width, height, view) => {
    const { zoom, project, base } = view;
    const origin = view.cache ?? view.origin;
    // Overscan for the first visit. Only the camera moves during the reveal.
    const extraX = scene.game.fieldAssets.roots && !view.cache ? Math.ceil(scene.scale.width * .15) : 0;
    const extraY = scene.game.fieldAssets.roots && !view.cache ? Math.ceil(scene.scale.height * .15) : 0;
    width += extraX * 2;
    height += extraY * 2;
    if (map.camera.followFrom || scene.game.fieldAssets.roots) {
      // The moving camera can see over two frames in both dimensions.
      // Keep one bounded layer and never upload it while following the hero.
      texture.setSize(Math.min(2048, Math.ceil(width)), Math.min(2048, Math.ceil(height)));
      layer.setSizeToFrame();
    }
    layer.setPosition((-origin.x - extraX) / zoom, (-origin.y - extraY) / zoom).setDisplaySize(width / zoom, height / zoom);
    ctx.setTransform(texture.width / width, 0, 0, texture.height / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (scene.game.fieldAssets.roots) {
      paintRoots(ctx, { ...view, project(p) {
        const pos = project(p);
        return { x: pos.x + extraX + origin.x - view.origin.x, y: pos.y + extraY + origin.y - view.origin.y };
      } }, map, width, height, scene.game.fieldAssets.variant);
      texture.refresh();
      return;
    }
    if (map.camera.followFrom) {
      const { grass } = scene.game.fieldAssets;
      if (grass) {
        grass.paint(ctx, scene.textures.get(grass.key).getSourceImage(), view, map.spawn, width, height);
      } else {
        ctx.fillStyle = '#102f34bb';
        ctx.fillRect(0, 0, width, height);
      }
      paintGlade(scene, map, objects, view, ctx, pool, grass);
      texture.refresh();
      return;
    }
    let seed = 73;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const foot = project(map.spawn);
    const rear = project(map.walkBounds);
    const front = project({ x: map.spawn.x, y: map.walkBounds.y + map.walkBounds.h });
    const radius = foot.x - rear.x;
    const unit = Math.max(0.52, zoom);
    ctx.fillStyle = '#102f34a8';
    ctx.fillRect(0, 0, width, height);
    pool(foot.x, foot.y, radius * 1.8, (front.y - rear.y) * 0.94, '#afbb57ed');
    pool(foot.x, rear.y, radius * 1.6, height * 0.41, '#81964dbe');
    pool(foot.x, front.y, radius * 1.15, height * 0.37, '#627f3aa0');

    // Soft echoes of the map canopy beyond the walking limits. Keep all
    // opaque silhouettes on the original collision-bearing sprites.
    for (const tree of foliage) {
      const side = Math.sign(tree.x - map.spawn.x);
      const near = tree.y > map.spawn.y;
      const image = scene.textures.get(tree.assetId).getSourceImage();
      ctx.save();
      ctx.translate(foot.x, near ? front.y : rear.y);
      ctx.scale(side, 1);
      for (let i = 0; i < 12; i++) {
        // Keep four samples per bush so the rest of the meadow stays fixed.
        const flank = i >= 6;
        const size = unit * (flank ? 360 + random() * 340 : 300 + random() * 400);
        const x = flank ? radius + size * (0.29 + random() * 0.27) : radius * random();
        const offset = flank ? random() * (front.y - rear.y) * 0.6 : -size * 0.29 - random() * 55;
        ctx.save();
        ctx.translate(x, near ? -offset : offset);
        ctx.rotate((random() - 0.5) * (flank ? 0.28 : 0.42));
        ctx.globalAlpha = flank ? 0.25 : 0.55;
        ctx.drawImage(image, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.restore();
    }

    // Broken patches of sunlight and short, low-contrast blades.
    for (let i = 0; i < 320; i++) {
      const x = random() * width;
      const y = random() * height;
      const size = (24 + random() * 110) * unit;
      pool(x, y, size, size * 0.66, random() < 0.5 ? '#14383042' : '#d7df692c');
    }
    pool(foot.x, foot.y - 42, radius * 0.85, height * 0.26, '#fff09185');
    for (let i = 0; i < Math.min(1400, width * height / 720); i++) {
      const x = random() * width;
      const y = random() * height;
      const size = (2 + random() * 7) * unit;
      ctx.fillStyle = random() < 0.5 ? '#203f2b40' : '#e1ea8238';
      ctx.beginPath();
      for (let j = -1; j <= 1; j++) {
        const tip = y - size * (0.32 + random());
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + j * size * 0.3, tip, x + (j + 0.32) * size, tip);
        ctx.lineTo(x + (j * 0.43 + 0.2) * size, y);
      }
      ctx.fill();
    }

    for (const { approach, id } of map.hotspots) {
      const gate = project({ x: approach.x, y: base });
      const entry = project(approach);
      const side = Math.sign(foot.x - entry.x);
      // A worn strip straight out of the doorway, bending in towards spawn.
      const bend = (entry.y - gate.y) / (foot.y - gate.y);
      for (let i = 0; i < 64; i++) {
        const t = i / 64;
        const u = Math.max(0, (t - bend) / (1 - bend));
        const x = entry.x + (foot.x - entry.x) * u * u * (3 - 2 * u)
          + side * Math.sin(t * Math.PI * 3) * radius * 0.035;
        const y = gate.y + t * (foot.y - gate.y);
        const r = (42 + random() * 24 + 22 * t) * unit;
        ctx.globalAlpha = Math.min(1, (1 - t) * 4);
        pool(x, y, r, r * 0.78, id === 'arena' ? '#ffd37f25' : '#dbbf8522');
        for (let j = 0; j < 5; j++) {
          ctx.fillStyle = random() < 0.55 ? '#93623330' : '#fff3ae46';
          ctx.beginPath();
          ctx.ellipse(x + (random() - 0.5) * r * 1.6, y + random() * 14 * unit,
            (1 + random() * 7) * unit, (1 + random() * 2) * unit, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      pool(gate.x, gate.y, radius * 0.55, 144 * unit, id === 'arena' ? '#ffbe5088' : '#94b3ce55');
    }
    for (const obj of objects) {
      if (obj.hotspotId || !scene.textures.exists(obj.assetId)) continue;
      const { x, y } = project(obj);
      const bush = obj.id.startsWith('bush');
      const w = bush ? 186 : obj.id.startsWith('sprout') ? 42 : 68;
      const drop = obj.y > map.spawn.y ? (bush ? 28 : 4) : (bush ? 85 : 26);
      pool(x, y + drop * zoom, w * zoom, w * zoom * 0.34, '#10241bb0');
    }
    texture.refresh();
  };
}
