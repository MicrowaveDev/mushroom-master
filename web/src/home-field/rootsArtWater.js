// The western tip (0, 0) stays fixed across compositions. All wet pixels
// lie east of it, including the backwater under the cascade.
export function pond(ctx, brush, x, y, variant) {
  const { rand, glow, fade, oval, root, fern, spray, shape } = brush;
  ctx.save();
  ctx.translate(x, y);
  const { sx, sy, shore } = pondShape(variant);
  ctx.scale(sx, sy);
  glow(220, 0, 350, 330, '#0c2032ed');
  ctx.lineWidth = 56;
  ctx.strokeStyle = '#283b34';
  ctx.stroke(shore);
  ctx.lineWidth = 36;
  ctx.strokeStyle = '#182431';
  ctx.stroke(shore);
  ctx.fillStyle = '#0c3546';
  ctx.fill(shore);
  ctx.save();
  ctx.clip(shore);
  glow(215, 8, 205, 178, '#16c4b8');
  glow(187, 29, 100, 67, '#81f9c78e');
  for (let i = 0; i < 360; i++) {
    oval(rand() * 480, rand() * 415 - 216, 2 + rand() * 28, .6 + rand() * 2.5,
      i % 3 ? '#03274642' : '#a2f7e14d', rand() * .17 - .085);
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#7ceadc75';
  ctx.stroke(shore);
  ctx.restore();

  // Clumps on the bank, with occasional strands reaching over the water.
  for (const [u, v] of [[13,-42],[74,-75],[143,-137],[55,96],[128,151],[197,203],[355,161],[447,119]]) {
    for (let i = 0; i < 13; i++) {
      const px = u + rand() * 64 - 28;
      const py = v + rand() * 29 - 13;
      const r = 6 + rand() * 20;
      oval(px, py, r, r * .71, '#142431');
      oval(px, py - r * .28, r * .92, r * .54, '#4d6244');
      oval(px - 2, py - r * .58, r * .65, r * .23, '#9d9f4d');
    }
  }
  // Break the far contour with shadowed foliage and reeds.
  if (variant !== 'B') {
    spray(344, -207, 114);
    spray(417, -164, 83, true);
    fern(292, -195, .62);
  }
  spray(473, -39, 67);
  fern(457, 32, .86);
  fern(128, 173, .49);
  root(465, 186, -292, 5, 65);
  root(461, 225, -188, -90, 51, -1);
  fern(362, 207, .91);
  for (const [u, v, r] of [[48,11,22],[80,40,16],[102,8,11],[150,98,25],[188,108,14],[217,84,17]]) {
    oval(u, v + 5, r, r * .55, '#062533b0');
    oval(u, v, r, r * .54, fade(u, v - r * .6, u, v + r * .6, '#d7e574', '#849633', '#436841'));
    shape(`M${u} ${v}l${r} -5 v6Z`, '#10444a');
    oval(u - 5, v - 3, 3, 1.6, '#fdffe4ba');
  }
  if (variant === 'B') {
    for (const [u, v] of [[227,-232],[411,-171],[385,-74],[417,-307],[200,-299]]) {
      spray(u, v, 90);
      spray(u - 20, v - 30, 55, true);
    }
    root(572, -399, -359, 199, 98);
    root(470, -142, -136, 105, 66);
    spray(452, -111, 92);
    spray(511, -338, 162);
    fern(410, -41, .85);
    for (const [u, v, drop] of [[301,-302,87],[274,-223,47],[289,-183,74],[239,-116,94]]) {
      ctx.save();
      ctx.translate(u, v);
      oval(26, 0, 58, 12, '#5eafc5ae');
      for (const side of [-1, 1]) {
        for (let j = 0; j < 11; j++) {
          const px = 27 + side * (43 + rand() * 51);
          const py = rand() * 40 - 10;
          const size = 9 + rand() * 23;
          oval(px, py, size, size * .72, '#102634');
          oval(px, py - 4, size * .89, size * .51, '#355053');
          oval(px - 4, py - 9, size * .73, size * .24, '#718355');
        }
      }
      shape(`M0 0 Q-16 9 -23 ${drop} H45 Q39 24 61 0Z`,
        fade(0, 0, 0, drop, '#c6fff7', '#458ead', '#175376', '#9bf5fc'));
      for (let i = 0; i < 16; i++) {
        const a = rand() * 59;
        shape(`M${a} 0 q-18 17 -21 ${drop} q4 -53 26 ${-drop}Z`, '#e1ffff6a');
      }
      glow(14, drop, 92, 45, '#a2faffc7');
      for (let i = 0; i < 67; i++) {
        oval(rand() * 111 - 40, drop + rand() * 23 - 13, rand() * 9, rand() * 3, '#d2ffff9c');
      }
      ctx.restore();
    }
  }
  ctx.restore();
}


// Share the drawn silhouette with input. Use projected world Y because the
// shallow foreground and the band above spawn have different camera slopes.
function pondShape(variant) {
  const [sx, sy] = variant === 'A' ? [.68, .64] : variant === 'C' ? [.87, .85] : [1, 1];
  const shore = new Path2D(`M0 0 C0 -78 108 -60 136 -121 S208 -133 247 -197
    C326 -241 478 -173 448 -99 C410 -20 526 47 445 120
    C391 171 345 134 305 184 C236 239 138 187 125 142 C99 100 0 97 0 0Z`);
  return { sx, sy, shore };
}

let hitContext;
export function shoreTarget({ map, roots, variant }, view, point) {
  if (!roots) return;
  const edge = map.walkBounds.x + map.walkBounds.w;
  const x = point.x - edge - 32;
  if (x < 0 || x > 540) return;
  const y = map.camera.followFrom ? 1120 : 760;
  const { sx, sy, shore } = pondShape(variant);
  hitContext ??= document.createElement('canvas').getContext('2d');
  if (hitContext?.isPointInPath(shore, x / sx, (view.worldY(point.y) - view.worldY(y)) / sy)) {
    return { x: edge - 28, y };
  }
}
