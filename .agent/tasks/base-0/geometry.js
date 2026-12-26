import map from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import { contact, radius } from '../../../app/shared/home-field/geometry.js';
import assert from 'node:assert/strict';

export const grid = { x: 1464, y: 400, cols: 4, rows: 2, w: 132, h: 96 };
export const variants = {
  estate: [1, 0, 1],
  village: [0, 3, 1],
  heart: [1, 0, 0],
};
export const relocated = {
  rightMushrooms: { x: 2024, w: 24 },
  mushroom_cluster_violet_1: { x: 2024, w: 24 },
  bush_dark_top_right: { y: 172 },
  topForest: { w: 2048 },
  bottomEdge: { w: 2048 },
};
export function objects([col, lamp, row]) {
  const x = (c) => grid.x + c * grid.w;
  return [
    { objectId: 'mushroom_house', col, row: 0, x: x(col) + 198, y: 592, w: 396, h: 192 },
    { objectId: 'mushroom_lantern', col: lamp, row, x: x(lamp) + 66, y: 496 + row * 96, w: 132, h: 96 },
  ];
}
export function check() {
  const runs = [];
  assert.equal(radius, 28);
  for (const col of [0, 1])
    for (const row of [0, 1]) {
      const placed = objects([col, col ? 0 : 3, row]);
      const walls = map.collision.map((r) => ({ ...r, ...relocated[r.id] }));
      for (const o of placed) {
        assert(o.x - o.w / 2 >= grid.x && o.x + o.w / 2 <= 1992 && o.y - o.h >= grid.y && o.y <= 592);
        assert(
          walls.every(
            (r) => o.x + o.w / 2 < r.x || o.x - o.w / 2 > r.x + r.w || o.y < r.y || o.y - o.h > r.y + r.h,
          ),
        );
      }
      assert.equal(Math.abs(placed[0].x - placed[1].x), 264);
      walls.push(...placed.map((o) => ({ x: o.x - o.w / 2, y: o.y - o.h, w: o.w, h: o.h })));
      const door = [placed[0].x, 672];
      const path = [[896, 760], [1300, 760], [1464, 704], [door[0], 704], door];
      const sweeps = [];
      for (const gate of map.hotspots) {
        const route = [
          ...path,
          ...path.slice(0, -1).reverse(),
          [gate.approach.x, 660],
          [gate.approach.x, 536],
        ];
        route.forEach(([x, y], i) => {
          assert(x >= 480 && x <= 1992 && y >= 310 && y <= 884);
          if (!i) return;
          const [a, b] = route[i - 1];
          const safe = (p) => walls.every((r) => contact({ x: a, y: b }, { x, y }, r, p) === Infinity);
          assert(safe(radius));
          for (const other of map.hotspots)
            if (i !== route.length - 1 || gate !== other)
              assert.equal(contact({ x: a, y: b }, { x, y }, other.rect, 0), Infinity);
          let pad = radius;
          while (pad < 256 && safe(pad + 1)) pad++;
          sweeps.push({ to: [x, y], extra: pad - radius });
        });
      }
      runs.push({ placed, door, sweeps });
    }
  return runs;
}
