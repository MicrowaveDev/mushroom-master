import { brushes } from './rootsArtForest.js';
import { pond } from './rootsArtWater.js';

function grass(ctx, brush, { left, right, top, bottom, hero }) {
  const { rand, glow, oval, fade } = brush;
  const w = right - left;
  const h = bottom - top;
  ctx.fillStyle = '#799439a9';
  ctx.fillRect(left - 180, top - 160, w + 360, h + 320);
  const patches = Math.ceil(w * h / 4200);
  for (let i = 0; i < patches; i++) {
    const x = left + rand() * w;
    const y = top + rand() * h;
    const r = 43 + rand() * 140;
    glow(x, y, r, r * .74, i % 2 ? '#0e463959' : '#f4da553d');
  }
  glow(hero.x, hero.y - 51, 440, 377, '#f8f77c9d');
  // Broken, low-contrast strokes soften the tile repeat without
  // introducing any additional landmarks in the building area.
  const strokes = brushes(ctx);
  for (const color of ['#133f3112', '#f8ee8417', '#fff88e12']) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < Math.min(patches * 3, 960); i++) {
      if (i && i % 60 === 0) {
        ctx.fill();
        ctx.beginPath();
      }
      const x = left + strokes.rand() * w;
      const y = top + strokes.rand() * h;
      for (let j = 0; j < 5; j++) {
        const u = x + strokes.rand() * 37;
        const v = y + strokes.rand() * 23;
        const d = 3 + strokes.rand() * 18;
        ctx.moveTo(u, v);
        ctx.quadraticCurveTo(u + d, v - 10, u + d * 1.65, v - 4);
        ctx.quadraticCurveTo(u + d, v - 4, u, v);
      }
    }
    ctx.fill();
  }
  for (let i = 0; i < patches * 2; i++) {
    const x = left + rand() * w;
    const y = top + rand() * h;
    const s = 3 + rand() * 9;
    oval(x, y, s, s * .23, '#11382d29');
    ctx.beginPath();
    for (let j = -2; j <= 2; j++) {
      const t = y - s * (.4 + rand());
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + j * 2, t, x + j * s * (.37 + rand() * .64), t);
      ctx.lineTo(x + j * 3 + 2, y);
    }
    ctx.fillStyle = i % 3 ? '#f0f66537' : '#204f3136';
    ctx.fill();
  }
  // Fade into the canopy from inside the walking limits.
  for (const [x, y, dx, dy] of [[left,top,1,0],[right,bottom,-1,0],[left,top,0,1],[right,bottom,0,-1]]) {
    ctx.fillStyle = fade(x - dx * 114, y - dy * 114, x + dx * 141, y + dy * 141,
      '#091928', '#123635ba', '#1d473100');
    ctx.fillRect(left - 185, top - 165, w + 370, h + 330);
  }
}

function threshold(brush, { x, y, end, arena }) {
  const { glow, oval, rand } = brush;
  const depth = end - y + 32;
  glow(x, y, 184, depth + 42, arena ? '#ffb440d1' : '#58aaa09e');
  for (let i = 0; i < 80; i++) {
    const t = rand();
    const u = x + (rand() - .5) * (109 - 38 * t) + Math.sin(t * 5) * 8;
    const v = y + t * depth * (1 - Math.abs(u - x) / 220);
    glow(u, v, 21 + rand() * 26, 22, arena ? '#db90595b' : '#486b3f54');
    oval(u, v, rand() * 14, rand() * 4, arena ? '#ffdf8d89' : '#a9bd6c94');
    if (i % 5 === 0) {
      oval(u, v + 3, 7, 4, '#43353077');
      oval(u, v, 6, 3, arena ? '#eed292' : '#91a393');
    }
  }
  glow(x, y + 15, 99, depth, arena ? '#ffec9cd9' : '#aedb9755');
}

function grove(ctx, brush, scene, variant) {
  const { cap, root, spray, fern, rand, glow } = brush;
  const { left, top, bottom, right, bank } = scene;
  const { minX, maxX, minY, maxY } = scene.reference || scene;
  // Continue beyond the original overscan without advancing the desktop seed.
  if (scene.reference) {
    // Fill panoramic and rotated views behind the reference trees. Keep
    // this brush independent so resizing never reseeds the primary grove.
    const sides = brushes(ctx);
    for (const [edge, reach, sign] of [[minX, minX - scene.minX, -1], [maxX, scene.maxX - maxX, 1]]) {
      for (let d = 96; d < reach + 190; d += 172) {
        for (let y = top + Math.floor((scene.minY - top) / 140) * 140; y < scene.maxY + 180; y += 140) {
          sides.spray(edge + sign * (d + sides.rand() * 48), y + sides.rand() * 70, 180 + sides.rand() * 70);
        }
      }
    }
    const far = brushes(ctx);
    for (let y = minY - 180; y > scene.minY - 240; y -= 146) {
      for (let x = minX; x < maxX; x += 172) {
        far.spray(x, y + far.rand() * 65, 175 + far.rand() * 60);
        if (far.rand() < .4) far.cap(x, y, 65 + far.rand() * 80, -.13, false);
      }
    }
    for (let y = maxY + 120; y < scene.maxY + 170; y += 137) {
      for (let x = minX; x < maxX; x += 170) far.spray(x, y + far.rand() * 74, 224);
    }
  }
  // Depth behind the caps on tall displays. Use an independent brush
  // so a different crop cannot shift the foreground planting.
  const back = brushes(ctx);
  for (let y = top - 186; y > minY - 240; y -= 146) {
    for (let x = minX - 80; x < maxX + 200; x += 141 + back.rand() * 76) {
      back.spray(x, y + back.rand() * 65, 143 + back.rand() * 84);
      if (back.rand() < .4) back.cap(x, y + 32, 54 + back.rand() * 80, -.13, false);
    }
  }
  ctx.fillStyle = brush.fade(0, top - 540, 0, top - 74, '#071625c9', '#0b304900');
  ctx.fillRect(scene.minX, scene.minY, scene.maxX - scene.minX, top - 74 - scene.minY);
  // Distant colonies seen through breaks in the nearer foliage.
  glow(left + 538, top - 285, 710, 540, '#38768a9c');
  for (let x = left - 430; x < right + 480; x += 125 + rand() * 165) {
    const y = top - 115 - rand() * 174;
    cap(x, y, 61 + rand() * 76, rand() * .45 - .21, false);
    cap(x + 75, y + 12, 46, -.24, false);
  }
  function copse(x, y, r) {
    glow(x, y + r * .31, r * 1.5, r * .86, '#041321bd');
    spray(x, y, r);
    spray(x - r * .44, y - r * .16, r * .63, rand() > .71);
    spray(x + r * .51, y - r * .32, r * .54, rand() > .77);
  }
  for (let x = left - 468; x < right + 470; x += 95 + rand() * 93) {
    copse(x, top - 49 - rand() * 83, 91 + rand() * 70);
    copse(x, bottom + 123 + rand() * 62, 85 + rand() * 68);
  }
  for (let y = top - 210; y <= bottom + 370; y += 86 + rand() * 68) {
    for (let x = left - 458; x > minX - 201; x -= 212) back.spray(x, y, 191);
    for (let x = right + 581; x < maxX + 201; x += 226) back.spray(x, y, 218);
    copse(left - 283, y, 145 + rand() * 108);
    copse(left - 88 - rand() * 79, y + 81, 92 + rand() * 43);
    // Leave a tapering gap between groups at the waterline.
    const inset = Math.max(0, 1 - Math.abs(y - bank) / 275);
    copse(right + 189 + 250 * inset, y, 154 + rand() * 78);
    copse(right + 413, y + 63, 209);
  }

  glow(left + 487, top - 201, 532, 264, '#122643ad');
  root(left - 520, top - 460, 604, 476, 175);
  root(left - 318, top - 292, 249, 559, 109, -1);
  cap(left + 75, top - 44, 177, -.21, true);
  cap(left - 130, top + 50, 93, .26, false);
  cap(left + 471, top - 88, 125, .09, false);
  cap(left + 354, top - 61, 58, -.13, false);
  root(left - 248, top - 48, 538, 55, 81, -1);
  copse(left - 246, top - 22, 126);
  copse(left - 82, top + 253, 81);
  copse(left + 79, top - 36, 81);
  fern(left + 177, top + 2, .77);

  const high = Math.min(bank - 285, top + 32);
  cap(right + 138, high, 240, .22, true);
  cap(right - 81, high + 12, 86, -.24, false);
  root(right + 537, high - 286, -673, 289, 163);
  root(right + 291, high - 193, -300, 235, 87, -1);
  copse(right + 293, high - 142, 113);
  copse(right + 44, high - 16, 95);
  // A low shelf of damp moss gives the character a visible place to stand.
  glow(right - 45, bank, 172, 103, '#97ae56');
  glow(right + 14, bank, 111, 58, '#ccb472');
  for (let i = 0; i < 38; i++) {
    const x = right + 22 - back.rand() * 83;
    const y = bank + (back.rand() - .5) * 92;
    back.oval(x, y, 2 + back.rand() * 7, 2, i % 2 ? '#f5da8670' : '#3a50295c');
  }
  pond(ctx, brush, right + 32, bank, variant);

  const heavy = variant === 'C';
  cap(left - 239, bottom + 84, heavy ? 327 : 269, .18, true);
  cap(left - 45, bottom + 91, 77, -.18, false);
  cap(left + 36, bottom + 81, 44, .22, false);
  for (let x = left - 420; x < right + 125; x += 368 + rand() * 158) {
    const y = bottom + (heavy ? 25 : 62) + rand() * 51;
    root(x, y, 565 + rand() * 100, rand() * 99, heavy ? 173 : 97);
    root(x + 55, y + 142, 526, -121, heavy ? 113 : 58, -1);
    root(x + 234, y + 183, 270, -119, 53);
    copse(x + 28, y + 83, 107);
    spray(x + 220, y + 4, 41 + rand() * 45, rand() > .4);
    if (rand() > .33) cap(x + 143, y + 111, 37 + rand() * 57, -.21, false);
    fern(x + 315, y + 136, .47 + rand());
    copse(x + 108, y + 207, 135);
    copse(x + 423, y + 226, 190);
    for (let v = y + 365; v < maxY + 130; v += 139) {
      back.spray(x + 96, v, 207);
      back.spray(x + 290, v + 51, 197);
    }
  }
}

function compose(ctx, scene, variant) {
  const { minX, minY, maxX, maxY } = scene;
  const brush = brushes(ctx);
  ctx.fillStyle = '#091928';
  // Leave the active terrain transparent under the washes.
  ctx.beginPath();
  ctx.rect(minX, minY, maxX - minX, maxY - minY);
  ctx.rect(scene.left - 130, scene.top - 125, scene.right - scene.left + 260, scene.bottom - scene.top + 250);
  ctx.fill('evenodd');
  grass(ctx, brush, scene);
  grove(ctx, brush, scene, variant);
  const shade = brush.fade(0, scene.reference?.minY ?? minY, 0, scene.reference?.maxY ?? maxY, '#07152b85', '#061b2b00', '#061b2b00', '#061b2b00', '#030f20ab');
  ctx.fillStyle = shade;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  for (const gate of scene.gates) threshold(brush, gate);
}

// Project the anchors separately. Between gates, spawn and foreground
// the camera changes slope, while the silhouettes keep their aspect ratio.
export function paintRoots(ctx, view, map, width, height, variant = 'B') {
  const { project, zoom } = view;
  const { x, y, w, h } = map.walkBounds;
  const origin = project({ x: 0, y: 0 });
  const row = value => (project({ x: 0, y: value }).y - origin.y) / zoom;
  const gates = map.hotspots.map(({ id, approach }) => ({
    arena: id === 'arena', x: approach.x, end: row(approach.y),
    y: row(id === 'journey' ? map.camera.gates?.far ?? view.base : view.base)
  }));
  const ref = view.reference;
  const reference = ref && {
    minX: (-216 - ref.origin.x) / ref.zoom, maxX: (1656 - ref.origin.x) / ref.zoom,
    minY: (-135 - ref.origin.y) / ref.zoom, maxY: (1035 - ref.origin.y) / ref.zoom
  };
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.scale(zoom, zoom);
  compose(ctx, {
    reference, left: x, right: x + w, top: row(y), bottom: row(y + h),
    bank: row(map.camera.followFrom != null ? 1120 : 760),
    hero: { x: map.spawn.x, y: row(map.spawn.y) }, gates,
    minX: -origin.x / zoom, maxX: (width - origin.x) / zoom,
    minY: -origin.y / zoom, maxY: (height - origin.y) / zoom
  }, variant);
  ctx.restore();
}

export function paintStill(canvas, variant = 'B') {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return false;
  const ratio = Math.min(2, window.devicePixelRatio || 1, 2048 / Math.max(width, height));
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const scale = Math.min(width / 1000, height / 1100);
  const w = width / scale;
  const h = height / scale;
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.fillStyle = '#52662f';
  ctx.fillRect(0, 0, w, h);
  compose(ctx, {
    left: w * .18, right: w * .687, top: h * .33, bottom: h * .74,
    minX: 0, minY: 0, maxX: w, maxY: h, bank: h * .56,
    hero: { x: w / 2, y: h * .55 }, gates: []
  }, variant);
  return true;
}
