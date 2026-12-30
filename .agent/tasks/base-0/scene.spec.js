import { evidenceDir } from '../../../tests/game/evidence-path.js';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { api, createSession, resetDevDb } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import map from '../../../app/shared/home-field/home-field-map.json' with { type: 'json' };
import registry from '../art-q/evidence.json' with { type: 'json' };
import { check, grid, objects, variants } from './geometry.js';

const art = ['house', 'lamp'].map((id) => {
  const data = fs.readFileSync((process.env.ART_Q_ROOT ?? '../../../' + registry.root) + '/' + id + '.png');
  expect(createHash('sha256').update(data).digest('hex')).toBe(registry.assets[id].sha256);
  return 'data:image/png;base64,' + data.toString('base64');
});
test('continuous sweeps', () => {
  fs.writeFileSync(evidenceDir() + '/routes.json', JSON.stringify(check(), null, 2) + '\n');
});
for (const [width, height] of [
  [348, 620],
  [390, 844],
  [1440, 900],
])
  test('BASE-0 ' + width, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    await page.addInitScript((key) => {
      localStorage.setItem('sessionKey', key);
      localStorage.setItem('mushroomPreferredLang', 'ru');
    }, sessionKey);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [name, layout] of Object.entries(variants))
      for (const plot of [false, true]) {
        await page.goto('/home?field=1');
        if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
        const stage = page.getByTestId('home-field-stage');
        await expect(stage).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
        await page.evaluate(() => document.fonts.ready);
        await page.getByTestId('field-action').click({ trial: true });
        if (!plot)
          for (const id of ['arena', 'journey']) {
            await expect(page.getByTestId('gate-' + id)).toBeInViewport({ ratio: 1 });
            await page.getByTestId('gate-' + id).click({ trial: true });
          }
        if (!plot && name === 'estate') await captureScreenshot(page, evidenceDir(), width + '-control.png');
        const metrics = await stage.evaluate(
          async (el, { map, art, items, grid, name, plot }) => {
            const s = el.fieldGame.scene.scenes[0],
              v = s.view,
              z = v.zoom;
            const player = s.children.getByName('player');
            const dx = plot ? (s.scale.width > 1000 ? 368 : 616) : 0;
            const point = (x, y) => v.project({ x: x - dx, y });
            const { width: w, height: h } = s.scale;
            const images = await Promise.all(
              art.map(async (src) => {
                const img = new Image();
                img.src = src;
                await img.decode();
                return img;
              }),
            );
            s.game.events.emit('field-walked');
            s.scene.pause();
            for (const child of s.children.list) {
              if (child.texture?.key.startsWith('grass_') || child.name === 'clearing') continue;
              child.x -= dx;
              if (child.name === 'mushroom_cluster_violet_1') child.x += 436;
              if (child.name === 'bush_dark_top_right') child.y = v.worldY(212);
            }
            for (const gate of document.querySelectorAll('.field-gate')) {
              gate.style.transform = 'translateX(' + -dx * z + 'px)';
              if (gate.getBoundingClientRect().left < 0) gate.style.visibility = 'hidden';
            }
            const foot = plot ? { x: 1300, y: 760 } : map.spawn;
            for (const obj of [player, s.children.getByName('shadow')]) {
              obj.setPosition(foot.x - dx, v.worldY(foot.y));
            }
            if (plot) player.setFrame(0);
            const tex = s.textures.createCanvas('yard', w, h);
            const ctx = tex.getContext();
            s.add
              .image(-v.origin.x / z, -v.origin.y / z, 'yard')
              .setOrigin(0)
              .setScale(1 / z)
              .setDepth(1);
            const unit = Math.max(0.5, z);
            function pool(x, y, rx, ry, color) {
              ctx.save();
              ctx.translate(x, y);
              ctx.scale(rx, ry);
              const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
              g.addColorStop(0, color);
              g.addColorStop(1, color.slice(0, 7) + '00');
              ctx.fillStyle = g;
              ctx.fillRect(-1, -1, 2, 2);
              ctx.restore();
            }
            const yard = point(1710, 612);
            pool(yard.x, yard.y, 490 * unit, 410 * unit, '#a5bf5299');
            let seed = 41;
            const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            function trail(points, size = 60) {
              for (let i = 1; i < points.length; i++) {
                const a = point(...points[i - 1]),
                  b = point(...points[i]);
                const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / unit / 6);
                for (let j = 0; j < count; j++) {
                  const t = j / count,
                    x = a.x + (b.x - a.x) * t,
                    y = a.y + (b.y - a.y) * t,
                    r = size * unit;
                  pool(x, y, r, r * 0.75, '#fdda8229');
                  for (let k = 0; k < 4; k++) {
                    ctx.fillStyle = k % 2 ? '#81531e40' : '#fff3ae68';
                    ctx.beginPath();
                    ctx.ellipse(
                      x + (rand() - 0.5) * r * 1.6,
                      y + (rand() - 0.5) * r,
                      rand() * 6 * unit,
                      2 * unit,
                      0,
                      0,
                      7,
                    );
                    ctx.fill();
                  }
                }
              }
            }
            const door = items[0].x;
            if (name === 'estate')
              trail([
                [913, 760],
                [1120, 706],
                [1464, 704],
                [door, 704],
                [door, 622],
              ]);
            if (name === 'village') {
              for (const [x, y] of [
                [896, 700],
                [1710, 686],
              ]) {
                const p = point(x, y);
                pool(p.x, p.y, 240 * unit, 146 * unit, '#eec576bd');
                trail(
                  Array.from({ length: 31 }, (_, i) => [
                    x + 140 * Math.cos((i * Math.PI) / 15),
                    y + 60 * Math.sin((i * Math.PI) / 15),
                  ]),
                  47,
                );
              }
              trail(
                [
                  [1036, 700],
                  [1570, 686],
                ],
                78,
              );
            }
            if (name === 'heart') {
              for (const end of [
                [612, 564],
                [1180, 564],
                [896, 760],
                [1280, 704],
                [720, 790],
              ])
                trail([[896, 655], end], 42);
              for (const end of [
                [door, 610],
                [1930, 764],
                [1490, 593],
              ])
                trail([[1280, 704], [1710, 684], end], 42);
              for (const [x, y] of [
                [896, 655],
                [1710, 684],
              ]) {
                const p = point(x, y);
                pool(p.x, p.y, 124 * unit, 85 * unit, '#ffec8fcc');
              }
            }
            const boxes = (plot ? items : []).map(({ x, y }, i) => {
              const img = images[i],
                a = point(x, y);
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const c = canvas.getContext('2d');
              c.drawImage(img, 0, 0);
              const pixels = c.getImageData(0, 0, img.width, img.height).data;
              let l = img.width,
                r = 0,
                t = img.height,
                b = 0;
              for (let j = 0; j < pixels.length / 4; j++)
                if (pixels[j * 4 + 3] > 16) {
                  const u = j % img.width,
                    v = Math.floor(j / img.width);
                  l = Math.min(l, u);
                  r = Math.max(r, u);
                  t = Math.min(t, v);
                  b = Math.max(b, v);
                }
              const height = (i ? 56 : 100) * Math.max(1, z / 0.54),
                width = (height * (r - l + 1)) / (b - t + 1);
              pool(a.x, a.y, width * 0.7, 15 * unit, '#132415cb');
              if (i) pool(a.x, a.y - height * 0.72, 36, 36, '#ffbe5088');
              ctx.drawImage(img, l, t, r - l + 1, b - t + 1, a.x - width / 2, a.y - height, width, height);
              return { x: a.x - width / 2, y: a.y - height, width, height };
            });
            tex.refresh();
            return {
              zoom: z,
              area: v.area,
              hero: v.bounds(player.getBounds()),
              texture: player.texture.key,
              boxes,
              grid: [point(grid.x, grid.y), point(grid.x + 528, 592)],
              foot,
              dx,
              action: document.querySelector('[data-testid=field-action]').getBoundingClientRect().toJSON(),
            };
          },
          { map, art, items: objects(layout), grid, name, plot },
        );
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const key = width + '-' + name + '-' + (plot ? 'plot' : 'center');
        await captureScreenshot(page, evidenceDir(), key + '.png', { description: 'BASE-0 concept ' + key });
        const file = evidenceDir() + '/' + key + '.json',
          meta = JSON.parse(fs.readFileSync(file));
        fs.writeFileSync(file, JSON.stringify({ ...meta, ...metrics }, null, 2) + '\n');
        expect(meta.brokenImages).toEqual([]);
        expect(meta.document.scrollY).toBe(0);
        expect(meta.rawStatusTokens).toEqual([]);
        await page.getByTestId('field-action').click({ trial: true });
        expect(meta.overflowX).toBe(false);
        expect(metrics.texture).toContain('thalla');
        const { area, hero, boxes } = metrics;
        if (plot) {
          const [left, right] = [...boxes].sort((a, b) => a.x - b.x);
          expect(right.x - left.x - left.width).toBeGreaterThan(3);
          expect(left.x).toBeGreaterThan(hero.x + hero.width);
          const [a, b] = metrics.grid;
          expect(a.x).toBeGreaterThan(area.x);
          expect(b.x).toBeLessThan(area.x + area.width);
          expect(a.y).toBeGreaterThan(area.y);
          expect(b.y).toBeLessThan(area.y + area.height);
          expect((b.x - a.x) / 4).toBeGreaterThan(40);
          expect((b.y - a.y) / 2).toBeGreaterThan(36);
        }
        for (const box of [hero, ...(plot ? boxes : [])]) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          expect(box.y).toBeGreaterThanOrEqual(area.y);
          expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height);
        }
      }
  });
