// The wider estate uses a single passive light layer. All
// samples are anchored in the map, including the receding forest off its edge.
const anchors = import.meta.env?.MODE === 'home-field-test' ? {
  // Normalized trunk contact points from the six local tree studies.
  spruce_01: [0.492668, 0.920573], spruce_02: [0.505245, 0.879557],
  birch_01: [0.485775, 0.924479], birch_02: [0.491143, 0.901042],
  willow_01: [0.49551, 0.865885], willow_02: [0.487523, 0.914714]
} : null;

function sequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function forest(scene, ctx, pool, worldY) {
  const random = sequence(809);
  const image = key => scene.textures.exists(key) && scene.textures.get(key).getSourceImage();
  const bushes = [image('bush_cluster_dark_01'), image('bush_cluster_light_01')];
  function shrub(light, x, y, width, opacity = 1) {
    const bush = bushes[light];
    if (!bush) return;
    const foot = worldY(y);
    ctx.globalAlpha = opacity;
    pool(x, foot - width * (light ? 0.17 : 0.12), width * 0.53, width * 0.096, '#061b1b9a');
    ctx.drawImage(bush, x - width / 2, foot - width, width, width);
    ctx.globalAlpha = 1;
  }
  function tree(species, x, y, width, opacity = 1) {
    const key = species + (Math.floor(x / 91 + y / 37) % 2 ? '_02' : '_01');
    const tree = anchors && image(key);
    if (!tree) {
      shrub(0, x, y, width, opacity);
      return;
    }
    const [u, v] = anchors[key];
    // Keep silhouettes upright. The southern canopy ends below the walk lane.
    const height = Math.min(width * tree.height / tree.width, opacity === 1 ? 305 + x % 67 : 470,
      y > 2100 ? worldY(y) - worldY(1980) : Infinity);
    const w = height * tree.width / tree.height;
    const foot = worldY(y);
    ctx.globalAlpha = opacity;
    pool(x, foot - height * 0.012, w * 0.45, height * 0.064, '#061b1b9a');
    ctx.drawImage(tree, x - w * u, foot - height * v, w, height);
    ctx.globalAlpha = 1;
  }
  const pick = () => ['spruce', 'birch', 'willow'][Math.floor(random() * 3)];
  for (let row = 3; row >= 0; row--) {
    const opacity = 0.53 - row * 0.12;
    for (let x = -600; x < 3200; x += 148 + random() * 163) {
      tree(pick(), x, 98 - row * 210 + random() * 85, 270 + random() * 110, opacity);
      tree(pick(), x, 2460 + row * 214 + random() * 96, 320 + random() * 150, opacity);
    }
    for (let y = -440; y < 3160; y += 137 + random() * 156) {
      tree(pick(), 110 - row * 204, y, 315 + random() * 165, opacity);
      tree(pick(), 2650 + row * 204, y + 120, 315 + random() * 116, opacity);
    }
  }
  // The open gaps separate the trunks from the arches and the garden.
  for (const args of [
    ['spruce', 159, 344, 334], ['birch', 381, 293, 240], ['spruce', 739, 5, 183],
    ['willow', 896, 246, 363], ['spruce', 1376, 127, 241], ['spruce', 1510, 244, 320],
    ['birch', 1760, 286, 267], ['willow', 2110, 263, 370], ['spruce', 2410, 338, 287],
    ['willow', 212, 697, 445], ['spruce', 89, 1064, 364], ['birch', 318, 1115, 265],
    ['spruce', 156, 1490, 380], ['spruce', 302, 1560, 222], ['willow', 217, 1933, 426],
    ['spruce', 2534, 687, 224], ['birch', 2546, 1022, 250], ['willow', 2607, 1329, 370],
    ['spruce', 2547, 1780, 243], ['birch', 2566, 1956, 277], ['spruce', 150, 2270, 318],
    ['birch', 379, 2390, 230], ['willow', 696, 2340, 385], ['spruce', 988, 2480, 292],
    ['spruce', 1162, 2360, 246], ['birch', 1450, 2500, 297], ['willow', 1780, 2270, 361],
    ['spruce', 2140, 2290, 258], ['birch', 2370, 2260, 224], ['spruce', 2535, 2500, 321]
  ]) tree(...args);
  for (const args of [
    [0, 345, 420, 210], [1, 814, 282, 181], [0, 1520, 290, 295], [0, 1645, 316, 177],
    [1, 1990, 260, 204], [0, 304, 798, 218], [0, 219, 875, 302], [1, 311, 1320, 204],
    [0, 322, 1620, 228], [0, 2545, 771, 242], [1, 2561, 839, 235], [0, 2552, 1563, 238],
    [0, 2530, 1844, 214], [0, 275, 2340, 246], [1, 532, 2354, 211], [0, 926, 2360, 266],
    [0, 1129, 2438, 225], [1, 1680, 2367, 242], [0, 1918, 2350, 221], [0, 2020, 2367, 184],
    [0, 2420, 2408, 263]
  ]) shrub(...args);
}

function tracks(map, ctx, worldY, pool, palette = {
  sand: '#ffd57d41', fleck: '#fff2b778', earth: '#90532259'
}) {
  const random = sequence(590);
  // Sample by distance so sand density stays even round bends, including
  // where the portrait camera stretches the way up to the two arches.
  function trail(x, y, curves) {
    let next = 0;
    const stones = [];
    let lastX = x;
    let lastY = worldY(y);
    for (const [ax, ay, bx, by, endX, endY] of curves) {
      for (let i = 1; i <= 160; i++) {
        const t = i / 160;
        const s = 1 - t;
        const px = s ** 3 * x + 3 * t * s * (s * ax + t * bx) + t ** 3 * endX;
        const py = worldY(s ** 3 * y + 3 * t * s * (s * ay + t * by) + t ** 3 * endY);
        const dx = px - lastX;
        const dy = py - lastY;
        const length = Math.hypot(dx, dy);
        for (; next < length; next += 7) {
          const u = lastX + next * dx / length;
          const v = lastY + next * dy / length;
          const r = 62 + 14 * random() + 4 * Math.sin(u / 51 + v / 64);
          pool(u, v, r, r * 0.92, palette.sand, palette.shoulder);
          // Scatter worn earth along both shoulders instead of outlining them.
          for (let k = 0; k < 4; k++) {
            const offset = (random() - 0.5) * r * 1.53;
            const size = 1 + random() * 4;
            stones.push([u + offset * dy / length + random() * 7, v - offset * dx / length + random() * 7,
              size, random() > 0.34 ? palette.fleck : palette.earth]);
          }
        }
        next -= length;
        lastX = px;
        lastY = py;
      }
      x = endX;
      y = endY;
    }
    for (const [x, y, size, color] of stones) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * 0.53, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const { x, y } = map.spawn;
  for (const { id, approach } of map.hotspots) {
    const gate = map.layers.find(l => l.id === 'objects').objects.find(o => o.hotspotId === id);
    const side = Math.sign(x - gate.x);
    trail(gate.x, gate.y, [
      [gate.x, gate.y + 55, approach.x - side * 8, approach.y - 62, approach.x, approach.y],
      [approach.x + side * 14, approach.y + 111, x - side * 139, y - 15, x, y]
    ]);
    pool(gate.x, worldY(gate.y + 126), 158, 155, id === 'arena' ? '#ffbe5088' : '#94b3ce55');
  }
  trail(x, y, [[1199, 740, 1417, 740, 1550, 760], [1683, 780, 1963, 780, 2390, 760]]);
  trail(1460, 752, [[1340, 880, 1440, 1170, 1370, 1280], [1300, 1390, 900, 1300, 605, 1330]]);
}

export function paintGlade(scene, map, objects, view, ctx, pool, grass) {
  const { zoom, origin, worldY } = view;
  const random = sequence(1709);
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.scale(zoom, zoom);
  const light = (x, y, rx, ry, color) => pool(x, worldY(y), rx, (worldY(y + ry) - worldY(y - ry)) / 2, color);
  if (grass) ctx.globalAlpha = grass.wash;
  light(900, 620, 740, 750, '#c7ce62ff');
  light(1740, 870, 1060, 880, '#89a653ee');
  light(1480, 1520, 1210, 680, '#afba5efa');
  light(2180, 1510, 420, 670, '#849b44ce');
  for (let i = 0; !grass && i < 580; i++) {
    const x = 300 + random() * 2240;
    const y = 180 + random() * 1890;
    const radius = 38 + random() * 128;
    light(x, y, radius, radius * 0.75, random() > 0.42 ? '#ffe89932' : '#123f3855');
  }
  light(916, 666, 500, 425, '#fff29194');
  // Uneven clumps, with a second blade tone to carry the grass into shade.
  for (let i = 0; !grass && i < 2200; i++) {
    const x = random() * map.world.width;
    const y = worldY(120 + random() * 2110);
    const radius = 3 + random() * 9;
    ctx.fillStyle = random() < 0.5 ? '#18332140' : '#edee913e';
    ctx.beginPath();
    for (let j = -1; j <= 1; j++) {
      const tip = y - radius * (0.32 + random());
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + j * radius * 0.3, tip, x + (j + 0.32) * radius, tip);
      ctx.lineTo(x + (j * 0.43 + 0.2) * radius, y);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  tracks(map, ctx, worldY, pool, grass);
  forest(scene, ctx, pool, worldY);
  // Map props are bottom-aligned full PNGs. Lift each contact shadow
  // through its transparent lower margin, keeping it off the footpath.
  const margin = {
    bush_cluster_dark_01: 0.12, bush_cluster_light_01: 0.17, fallen_branch_mycelium: 0.25,
    mushroom_cluster_small_amber: 0.19, mushroom_cluster_small_violet: 0.18,
    mushroom_cap_red_spotted: 0.14, leaf_sprout_01: 0.24
  };
  for (const { x, y, assetId, size } of objects) {
    if (!size || !scene.textures.exists(assetId)) continue;
    pool(x, worldY(y) - size * (margin[assetId] ?? 0), size * 0.53, size * 0.096, '#10241bb0');
  }
  ctx.restore();
}
