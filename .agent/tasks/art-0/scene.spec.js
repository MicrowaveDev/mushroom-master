import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import { objects, variants } from '../base-0/geometry.js';
import { batch, grass, json, sha } from './batch.js';

const env = process.env;
const rows = batch(env.ESTATE_GRASS && json(env.ESTATE_GRASS), env.ESTATE_PROPS && json(env.ESTATE_PROPS));
const raw = env.ESTATE_GRASS || env.ESTATE_PROPS
  ? '.agent/home-field-workspace/review/estate-' + sha(JSON.stringify(rows)).slice(0, 16)
  : import.meta.dirname + '/raw';
fs.mkdirSync(raw, { recursive: true });

async function draw(stage, items) {
  return stage.evaluate(async (el, { items, rows }) => {
    const scene = el.fieldGame.scene.scenes[0];
    const v = scene.view, z = v.zoom;
    const dx = Math.min(616, 2048 - (scene.scale.width - v.origin.x) / z);
    const point = (x, y) => v.project({ x: x - dx, y });
    scene.game.events.emit('field-walked');
    scene.scene.pause();
    for (const child of scene.children.list) {
      if (child.texture?.key.startsWith('grass_') || child.name === 'clearing') continue;
      child.x -= dx;
      if (child.name === 'mushroom_cluster_violet_1') child.x += 436;
      if (child.name === 'bush_dark_top_right') child.y = v.worldY(212);
    }
    for (const gate of document.querySelectorAll('.field-gate')) {
      gate.style.transform = 'translateX(' + -dx * z + 'px)';
      if (gate.getBoundingClientRect().left < 0) gate.style.visibility = 'hidden';
    }
    const player = scene.children.getByName('player');
    for (const obj of [player, scene.children.getByName('shadow')]) obj.setPosition(1300 - dx, v.worldY(760));
    player.setFrame(0);
    const tex = scene.textures.createCanvas('estate', scene.scale.width, scene.scale.height);
    const ctx = tex.getContext();
    scene.add.image(-v.origin.x / z, -v.origin.y / z, 'estate').setOrigin(0).setScale(1 / z).setDepth(1);
    // Test-only approach guide. Actual terrain and editor arrive in BASE-1/3.
    ctx.save();
    ctx.strokeStyle = '#ffda8260';
    ctx.lineWidth = Math.max(26, 72 * z);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.filter = 'blur(6px)';
    ctx.beginPath();
    for (const [x, y] of [[913,760],[1120,706],[1464,704],[items[0].x,704],[items[0].x,622]]) {
      const p = point(x,y);
      ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
    ctx.restore();
    const boxes = [];
    for (const { objectId, x, y } of items) {
      const row = rows[objectId];
      const bytes = await (await fetch(row.url)).arrayBuffer();
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        n => n.toString(16).padStart(2, '0')).join('');
      if (digest !== row.sha256) throw Error('Rejected preview bytes: ' + objectId);
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const anchor = point(x, y);
      const limit = row.maxWidth ? row.maxWidth * row.crop[3] / row.crop[2] : Infinity;
      const height = Math.min(row.height, limit) * Math.max(1, z / 0.54);
      const width = height * row.crop[2] / row.crop[3];
      const left = anchor.x - width / 2, top = anchor.y - height;
      ctx.drawImage(img, ...row.crop, left, top, width, height);
      img.close();
      boxes.push({ objectId, digest, anchor, left, top, width, height });
    }
    tex.refresh();
    return { dx, zoom: z, boxes, hero: v.bounds(player.getBounds()), texture: player.texture.key,
      terrain: [...new Set(scene.children.list.map(c => c.texture?.key).filter(k => k?.startsWith('grass_')))] };
  }, { rows, items });
}

for (const [width, height] of [[348,620],[390,844],[1440,900]]) {
  test('estate combined ' + width, async ({ page, request }) => {
    await resetDevDb(request);
    const { sessionKey } = await createSession(request, {});
    await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
    await page.addInitScript(key => {
      localStorage.setItem('sessionKey', key);
      localStorage.setItem('mushroomPreferredLang', 'ru');
    }, sessionKey);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const byPath = new Map(Object.entries(rows).map(([id, row]) => [row.url, id]));
    await page.route(url => byPath.has(url.pathname), route => {
      const id = byPath.get(new URL(route.request().url()).pathname);
      return route.fulfill({ path: rows[id].file, contentType: 'image/png' });
    });
    const received = new Map();
    page.on('response', res => {
      const id = byPath.get(new URL(res.url()).pathname);
      if (id) received.set(id, res.body().then(sha));
    });
    const kinds = rows.oyster_bench ? ['pair','bench'] : ['pair'];
    if (width === 390) kinds.unshift('reject');
    for (const kind of kinds) {
      received.clear();
      await page.goto('/home?field=1');
      if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
      const stage = page.getByTestId('home-field-stage');
      await expect(stage).toHaveAttribute('aria-busy','false');
      await page.evaluate(() => document.fonts.ready);
      for (const gate of ['arena','journey']) await page.getByTestId('gate-' + gate).click({ trial: true });
      const items = objects(variants.estate);
      if (kind === 'bench') items[1].objectId = 'oyster_bench';
      if (kind === 'reject') {
        await page.route('**' + rows.mushroom_house.url, route =>
          route.fulfill({ path: rows.mushroom_lantern.file, contentType: 'image/png' }), { times: 1 });
        await expect(draw(stage, items)).rejects.toThrow('Rejected preview bytes: mushroom_house');
        expect(await received.get('mushroom_house')).toBe(rows.mushroom_lantern.sha256);
        continue;
      }
      const metrics = await draw(stage, items);
      const loaded = {};
      for (const id of [...grass, ...items.map(i => i.objectId)]) {
        loaded[id] = await received.get(id);
        expect(loaded[id]).toBe(rows[id].sha256);
      }
      expect(metrics.terrain.sort()).toEqual(grass);
      expect(metrics.texture).toContain('thalla');
      const [house, prop] = metrics.boxes;
      if (width === 348 && kind === 'bench') {
        expect(prop.width).toBeLessThanOrEqual(47);
        expect(prop.height).toBeLessThanOrEqual(34);
      }
      expect(house.left - prop.left - prop.width).toBeGreaterThan(3);
      expect(house.left + house.width).toBeLessThan(width);
      expect(prop.left).toBeGreaterThan(metrics.hero.x + metrics.hero.width);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.getByTestId('field-action').click({ trial: true });
      const key = width + '-' + kind;
      await captureScreenshot(page, raw, key + '.png', { description: 'Estate artwork fixture' });
      const file = raw + '/' + key + '.json', meta = json(file);
      expect(meta.brokenImages).toEqual([]);
      expect(meta.rawStatusTokens).toEqual([]);
      expect(meta.overflowX).toBe(false);
      const screenshotHash = sha(fs.readFileSync(raw + '/' + key + '.png'));
      fs.writeFileSync(file, JSON.stringify({ ...meta, ...metrics, loaded, screenshotHash }, null, 2) + '\n');
    }
  });
}

// The standard halo sheet has a fixed 256px cell. Keep the 512px house intact.
test('estate cutouts on four mattes', async ({ page }) => {
  const assets = Object.entries(rows).filter(([,row]) => row.side);
  await page.setViewportSize({ width: 1200, height: assets.length * 288 });
  await page.evaluate(entries => {
    document.body.style.margin = '0';
    for (const [id, row, data] of entries) {
      const strip = document.createElement('section');
      strip.style.display = 'flex';
      for (const color of ['black','white','#244b35','#b1c767']) {
        const cell = document.createElement('div');
        cell.style.cssText = 'background:' + color + ';width:300px;height:288px;display:grid;place-items:center';
        const img = new Image();
        img.src = data;
        img.alt = id;
        img.height = Math.min(280, Math.round(2 * row.height * row.side / row.crop[3]));
        cell.append(img);
        strip.append(cell);
      }
      document.body.append(strip);
    }
    return Promise.all(Array.from(document.images, img => img.decode()));
  }, assets.map(([id, row]) => [id, row, 'data:image/png;base64,' + fs.readFileSync(row.file).toString('base64')]));
  await captureScreenshot(page, raw, 'cutouts.png', { description: assets.map(([id]) => id).join(', ') });
  const catalog = assets.map(([id, row]) => ({
    id, type: 'prop', sourcePath: row.source, outputPath: id + '.png', width: row.side, height: row.side
  }));
  fs.writeFileSync(raw + '/assets.json', JSON.stringify({ assets: catalog }, null, 2) + '\n');
  fs.writeFileSync(raw + '/batch.json', JSON.stringify(rows, null, 2) + '\n');
  console.log('Estate evidence', raw);
});
