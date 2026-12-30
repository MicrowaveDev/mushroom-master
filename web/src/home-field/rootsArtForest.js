// Brushwork shared by the forest rim and the damp side of the bank.
// All distances here are in projected ground units, including stem heights.
export function brushes(ctx) {
  let seed = 951;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function gradient(fill, colors) {
    colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
    return fill;
  }
  const fade = (x, y, u, v, ...colors) => gradient(ctx.createLinearGradient(x, y, u, v), colors);
  function oval(x, y, w, h, color, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glow(x, y, w, h, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    ctx.fillStyle = gradient(ctx.createRadialGradient(0, 0, 0, 0, 0, 1), [color, color.slice(0, 7) + '00']);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function shape(path, paint) {
    ctx.fillStyle = paint;
    ctx.fill(new Path2D(path));
  }

  function cap(x, y, size, tilt, lit) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    oval(2, 0, 52, 10, '#07102287');
    shape('M-42 2 Q-6 -12 -24 -81 L22 -88 Q-14 -15 45 4 Q3 -3 -12 6 L-8 -1Z',
      fade(-18, -40, 18, -36, '#191934', '#8e6965', '#493555', '#1d1b32'));
    ctx.translate(0, -89);
    ctx.rotate(tilt);
    const underside = 'M-99 4 C-80 -25 44 -39 100 0 Q98 29 32 32 Q2 35 0 64 Q-10 33 -31 36 Q-92 34 -99 4';
    shape(underside, fade(0, -18, 0, 60, '#241930', '#6f4357', '#30213a', '#3c2a43'));
    for (let i = -15; i <= 15; i++) {
      const t = i / 15;
      const u = 97 * t;
      const v = -21 + t * t * 26;
      shape(`M${u} ${v} Q${u * .22} 4 ${t * 13} ${53 + rand() * 15} Q${u * .34} 3 ${u + 2} ${v}`,
        i % 3 ? '#ffbe8885' : '#2c1d34bd');
    }
    if (lit) {
      glow(1, 25, 82, 61, '#ff96259e');
      glow(0, 29, 42, 42, '#fff3a6bc');
    }
    const crown = 'M-100 7 C-103 -15 -55 -67 -14 -65 C33 -74 102 -30 100 3 C69 -14 48 -13 25 -19 C-10 -25 -74 -14 -100 7';
    shape(crown, fade(0, -68, 0, 5, '#686195', '#45356e', '#694777', '#b26b76', '#f9b985'));
    ctx.save();
    ctx.clip(new Path2D(crown));
    for (let i = 0; i < 80; i++) {
      const u = rand() * 200 - 100;
      oval(u, rand() * 74 - 68, 2 + rand() * 8, 1 + rand() * 2,
        rand() < .5 ? '#231b4845' : '#f6c2a448', u / 127);
    }
    ctx.restore();
    for (let i = -96; i < 97; i += 6) {
      oval(i, -19 + i * i * .0024, 3.5, .8 + rand(), '#ffc689bf', i / 220);
    }
    ctx.restore();
  }

  // A twisted ribbon. Each nested sweep shares the same line of growth.
  function root(x, y, reach, rise, girth, bend = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(reach / 500, girth / 100);
    const end = rise * 100 / girth;
    function strand(offset, width, color) {
      const start = (offset + width) * .28 + 44;
      const middle = offset * .65 - 90 * bend;
      const knee = end + bend * 24 + offset * .38;
      shape(`M0 ${offset * .28 + 44} C160 ${middle} 228 ${knee} 345 ${end - 15 + offset * .42}
        Q420 ${end - 51 + offset * .23} 500 ${end} Q433 ${end - 51 + offset * .23 + width * .21} 345 ${end - 15 + (width + offset) * .42}
        C229 ${knee + width * .73} 151 ${middle + width} 0 ${start}Z`, color);
    }
    strand(0, 116, '#091827');
    strand(0, 95, fade(0, 0, 480, end, '#3a3242', '#806457', '#474046', '#a58056'));
    for (let i = 0; i < 31; i++) {
      const h = rand() * 90;
      strand(h, 1 + rand() * 9, h > 49 || i % 3 ? '#100f264b' : '#f3bb7742');
    }
    // Sparsely lit moss islands break up the bark at the crown.
    for (let i = 0; i < 33; i++) {
      const t = (i * 43 % 101) / 101;
      const a = 1 - t;
      const px = 480*t*a*a + 684*t*t*a + 345*t*t*t;
      const py = 44*a*a*a - 270*bend*t*a*a + 3*(end + bend*24)*t*t*a + (end-15)*t*t*t;
      oval(px, py+3, 7+4*Math.sin(i), 4+2*Math.cos(i), i % 3 ? '#284142aa' : '#a69c59aa');
    }
    strand(58, 44, '#10172585');
    strand(85, 24, '#071927aa');
    ctx.restore();
  }

  // Each spray has a dark underside and several successively shorter leaf fans.
  function spray(x, y, r, sun = false) {
    const ink = sun ? ['#112835', '#24403b', '#476441', '#7f9647', '#bbbd59'] :
      ['#08192b', '#102639', '#15384a', '#215364', '#3c716e'];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - .5) * .65);
    ctx.scale(1, .7 + rand() * .52);
    oval(0, 0, r * .9, r * .39, ink[0]);
    for (let row = 1; row <= 4; row++) {
      const k = r * (.32 - row * .045);
      const leaves = new Path2D();
      const flecks = new Path2D();
      for (let i = -8; i <= 8; i++) {
        const t = i / 8;
        const u = (t + rand() * .16) * r * (1.11 - row * .12);
        const v = r * (.24 + .22 * t * t + rand() * .24 - row * .18);
        const angle = 1.57 - t * 1.16 + rand() * .88;
        const d = k * (.43 + rand() * .67);
        const dx = Math.cos(angle) * d;
        const dy = Math.sin(angle) * d;
        leaves.moveTo(u + dx, v + dy);
        leaves.ellipse(u, v, d, d * .48, angle, 0, Math.PI * 2);
        if (row > 1) {
          flecks.moveTo(u + dx * .77, v - d * .25 + dy * .77);
          flecks.ellipse(u, v - d * .25, d * .77, d * .23, angle, 0, Math.PI * 2);
        }
      }
      ctx.fillStyle = ink[row];
      ctx.fill(leaves);
      ctx.fillStyle = '#ffffaf20';
      ctx.fill(flecks);
    }
    ctx.restore();
  }

  function fern(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.rotate(i * .45);
      const h = 50 + rand() * 52;
      shape(`M0 0 Q-23 -42 8 ${-h} Q16 -38 0 0`, fade(0, 0, 0, -h, '#051c27', '#427150', '#acc45b'));
      shape(`M0 0 Q-4 -41 8 ${-h} Q19 -38 0 0`, '#132c39a6');
      ctx.restore();
    }
    ctx.restore();
  }
  return { rand, fade, oval, glow, shape, cap, root, spray, fern };
}
