import './forest-edge.css';
export { forestEdge } from './forest-edge.js';

// The 1B curves guide the paint and lantern pools only. Navigation uses
// the same 28-unit sweeps as anywhere else on the playable estate.
function sample(start, curves, worldY) {
  const points = [];
  let { x, y } = start;
  for (const [ax, ay, bx, by, endX, endY] of curves) {
    for (let i = points.length ? 1 : 0; i <= 140; i++) {
      const t = i / 140, s = 1 - t;
      const cubic = (a, b, c, d) => s ** 3 * a + 3 * t * s * (s * b + t * c) + t ** 3 * d;
      points.push([cubic(x, ax, bx, endX), worldY(cubic(y, ay, by, endY))]);
    }
    x = endX;
    y = endY;
  }
  return points;
}

export function guide(map) {
  const yard = sample(map.spawn, map.trails.yard, y => y);
  return [84, 150, 210, 282, 350, 425, 490, 547].map(i => yard[i]);
}

function scatter(points, spacing, visit) {
  let next = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x, dy = points[i][1] - y;
    const length = Math.hypot(dx, dy);
    for (; next < length; next += spacing) {
      visit(x + dx * next / length, y + dy * next / length, i / points.length, dy / length, dx / length);
    }
    next -= length;
  }
}

// Bake the irregular edges once per layout on a bounded patch of the
// existing clearing texture. Use the strongest footprint at the fork so
// crossing brush strokes do not add a bright seam.
function wear(ctx, roads, random) {
  const scale = .7;
  // Include the full falloff of the largest patch, including bends
  // outside the rectangle defined by the start and end points.
  const pad = 150;
  const points = roads.flatMap(road => road.points);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const left = Math.floor(Math.min(...xs)) - pad, top = Math.floor(Math.min(...ys)) - pad;
  const w = Math.ceil((Math.max(...xs) + pad - left) * scale);
  const h = Math.ceil((Math.max(...ys) + pad - top) * scale);
  const tint = document.createElement('canvas');
  tint.width = w;
  tint.height = h;
  const brush = tint.getContext('2d');
  const data = brush.createImageData(w, h);
  const ground = new Float32Array(w * h), intensity = new Float32Array(w * h);
  const n = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
  function noise(x, y, size) {
    x = x / size + 35;
    y = y / size + 22;
    const a = Math.floor(x), b = Math.floor(y);
    let u = x - a, v = y - b;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const p = (a & 255) + (b & 255) * 256;
    return (n[p] * (1 - u) + n[(p + 1) & 65535] * u) * (1 - v) +
      (n[(p + 256) & 65535] * (1 - u) + n[(p + 257) & 65535] * u) * v;
  }
  function patch(x, y, r, amount, oval) {
    const cx = (x - left) * scale, cy = (y - top) * scale, rx = r * scale, ry = rx * oval;
    const x0 = Math.max(0, Math.floor(cx - rx * 1.7)), x1 = Math.min(w, Math.ceil(cx + rx * 1.7));
    for (let py = Math.max(0, Math.floor(cy - ry * 1.7)); py < Math.min(h, cy + ry * 1.7); py++) {
      const dy = (py - cy) / ry;
      for (let px = x0; px < x1; px++) {
        const dx = (px - cx) / rx, f = 1.7 - Math.sqrt(dx * dx + dy * dy), idx = py * w + px;
        if (f > ground[idx]) {
          ground[idx] = f;
          intensity[idx] = amount;
        }
      }
    }
  }
  for (const { points, radius, weight, quiet } of roads) {
    scatter(points, 3, (x, y, t, sin, cos) => {
      const shift = noise(x + 156, y, 34) * 4.6 + noise(x, y, 92) * 8;
      const r = radius * (1 + noise(x + 285, y, 63) * .21 + noise(x - 29, y, 17) * .08) *
        (1 - .18 * t + .22 * Math.exp(-((t - .97) ** 2) / .003));
      const power = weight * (1 + .11 * noise(x, y, 40)) * (quiet ? .76 + .31 * noise(x + 29, y, 55) : 1);
      patch(x - sin * shift, y + cos * shift, r, power, .93);
    });
  }
  patch(...roads[0].points[0], 86, .94, .58);
  patch(...roads[1].points[0], 49, .91, .72);
  patch(...roads[0].points.at(-1), 80, .96, .42);
  patch(...roads[1].points.at(-1), 55, .55, .4);
  const clamp = v => Math.min(1, Math.max(0, v));
  const pixels = data.data;
  for (let idx = 0; idx < ground.length; idx++) {
    if (!ground[idx]) continue;
    const x = (idx % w) / 2, y = Math.floor(idx / w) / 2;
    const broad = noise(x, y, 17), patches = noise(x * .66, y, 5), grain = noise(x * .72, y, 1.7), dust = random() - .5;
    const edge = ground[idx] - .7 + .22 * broad + .155 * patches + .11 * grain + .085 * dust;
    const fill = clamp(.65 + edge * 1.54), soft = clamp(.46 + edge * .79);
    const m = clamp(.21 + edge * 1.08 + .14 * patches);
    const l = 6 * broad + 6 * patches + 3 * grain + 4 * dust + noise(x, y, 44) * 6;
    const f = idx * 4;
    pixels[f] = 145 + 47 * m + l;
    pixels[f + 1] = 111 + 36 * m + l * .87;
    pixels[f + 2] = 62 + 28 * m + l * .7;
    pixels[f + 3] = 255 * clamp((fill * .74 + soft * .33) * intensity[idx] * (1 + .08 * patches + .08 * grain + .04 * dust));
  }
  brush.putImageData(data, 0, 0);
  ctx.drawImage(tint, left, top, w / scale, h / scale);
}

function stones(ctx, roads, random, stoneRandom) {
  function rock(x, y, r, flat, shade) {
    const s = r * flat;
    const p = [[x - r, y], [x - r * .62, y - s * .72], [x + r * .41, y - s * .94],
      [x + r, y - s * .12], [x + r * .73, y + s * .61], [x - r * .24, y + s * .82]];
    function face(points, color) {
      ctx.beginPath();
      for (const [a, b] of points) ctx.lineTo(a, b);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    face(p.map(([a, b]) => [a + .7, b + s * .46]), '#4c382574');
    face(p, shade);
    face([p[0], p[1], p[2], [x + r * .3, y - s * .44], [x - r * .65, y - s * .18]], '#ffefbb83');
  }
  function tuft(x, y, r) {
    const count = 2 + Math.floor(random() * 4);
    for (let i = 0; i < count; i++) {
      const u = x + random() * r * 1.4, v = y + random() * 4.6;
      const h = r * (.44 + random() * .64), dx = (random() * 1.25 - .3) * h;
      ctx.fillStyle = ['#687633', '#536631', '#809042', '#455b2b', '#94a34b'][Math.floor(random() * 5)];
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.quadraticCurveTo(u + dx * .17, v - h * .66, u + dx, v - h);
      ctx.quadraticCurveTo(u + dx * .5, v - h * .28, u + r * .31, v);
      ctx.fill();
    }
  }
  for (const { points, radius, quiet, spots } of roads) {
    scatter(points, 6.9, (x, y, t, sin, cos) => {
      const q = (random() * 2 - 1) * radius;
      const u = x - q * sin, v = y + q * cos * .85;
      if (random() < .62) rock(u, v, 1.26 + random() ** 3 * 4.7, .52, random() < .65 ? '#d9b67799' : '#99714084');
      if (random() < .35) {
        const z = (random() < .5 ? 1 : -1) * radius * (.68 + random() * .67);
        const a = x - z * sin, b = y + z * cos * .81;
        if (random() < .73) tuft(a, b, 7 + random() * 14);
        else rock(a, b, 4.3 + random() * 5.3, .58, '#aa955f');
      }
      if (quiet && random() < .11) tuft(u, v, 7 + random() * 9);
    });
    for (const f of spots) {
      const [x, y] = points[Math.floor(f * (points.length - 1))], r = 9.5 + stoneRandom() * 19;
      rock(x + (stoneRandom() - .5) * 23, y + stoneRandom() * 5.7, r, .44, stoneRandom() < .5 ? '#aa936a' : '#b5a07a');
      if (stoneRandom() > .42) rock(x - r, y + 7, r * .43, .46, '#917955');
    }
  }
}

export function paint(map, ctx, worldY, pool, sequence) {
  const { common, arena, journey, yard } = map.trails;
  const [, , , , x, y] = common.at(-1);
  const roads = [
    { points: sample(map.spawn, [...common, ...arena], worldY), radius: 40, weight: .98,
      spots: [.11, .145, .32, .38, .41, .79, .84, .88, .92, .975] },
    { points: sample({ x, y }, journey, worldY), radius: 21, weight: .61, quiet: true,
      spots: [.13, .185, .21, .65, .68, .93] },
    { points: sample(map.spawn, yard, worldY), radius: 34, weight: .83, spots: [.035, .075, .11, .295, .315, .61, .65, .8, .83, .95] }
  ];
  wear(ctx, roads, sequence(907));
  stones(ctx, roads, sequence(520), sequence(1428));
  for (const { x, base, id } of map.layers.find(l => l.id === 'objects').objects) {
    if (!base) continue;
    const far = id === 'journey';
    const foot = worldY(base);
    pool(x, foot - 10, far ? 175 : 206, 29, '#101d18ca');
    pool(x, foot - 10, far ? 201 : 237, far ? 155 : 183, far ? '#95bdd828' : '#ffc657ac');
    for (const side of [-1, 1]) {
      const top = foot - (far ? 238 : 282);
      const post = x + side * (far ? 78 : 93);
      for (const [color, width] of [['#2f2118', 22], ['#845431', 11], ['#ab793e', 3]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(post, top - 26);
        ctx.lineTo(post + side * 6, top + 60);
        ctx.stroke();
      }
    }
  }
}
