import { evidenceDir } from '../../../tests/game/evidence-path.js';
// Reuse BASE-12's test-only SQLite server, ownership fixture and six scenarios.
import './yard.spec.js';
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { query } from '../../../app/server/db.js';
import { api } from '../../../tests/game/e2e-helpers.js';
import { open } from '../../../tests/game/home-base-fixture.js';
import { useEstateArt } from '../../../tests/game/home-base-art.js';
import { yard, benchId, moss } from '../../../tests/game/home-base-yard.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';

const file = '.agent/home-field-workspace/candidates/grass-c1/latest/d.png';
const hash = data => createHash('sha256').update(data).digest('hex');
const present = existsSync(file);

for (const [width,height] of [[348,620],[390,844],[1440,900]]) {
  test('[Req 15-B2/B3/B4] C1 walk and turn ' + width, async ({ page, request }) => {
    const errors = [], loaded = [];
    // Observe the actual decoded bitmap and its draw rectangle, including
    // the 2048 px cache cap. Do not change any draws or the camera.
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const draw = proto.drawImage;
      window.paints = [];
      proto.drawImage = function (img, ...args) {
        if (img.width === 1254 && img.height === 1254 && args.length === 4) {
          const { a, d, e, f } = this.getTransform();
          const [x,y,w,h] = args;
          window.paints.push({ x: (a*x+e)/this.canvas.width, y: (d*y+f)/this.canvas.height,
            w: w*a/this.canvas.width, h: h*d/this.canvas.height });
        }
        return draw.call(this,img,...args);
      };
      new MutationObserver((_,observer) => {
        if (document.querySelector('[data-testid=home-field-stage][aria-busy=false] canvas')) {
          window.firstReady = performance.now();
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true, attributes: true });
    });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (r.url().endsWith('/__estate__/d.png')) loaded.push(r.body().then(hash));
    });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await useEstateArt(page, true, true);
    const { stage, frame, ui, sessionKey, read } = await open(page, request);
    const { player } = await api(request, sessionKey, '/api/bootstrap');
    for (const id of [benchId, moss]) {
      await query("INSERT INTO player_asset_instances (id, player_id, asset_id, acquisition_source, acquisition_source_id, status, acquired_at, metadata_json) " +
        "VALUES ($1,$2,$3,'test',$3,'active',$4,'{}')", ['yard-' + id, player.id, id, new Date().toISOString()]);
    }
    await api(request, sessionKey, '/api/home-base', 'PUT', {
      expectedRevision: 0, introduced: true, mapVersion: 2, placements: yard
    });
    await page.reload();
    await expect(stage).toHaveAttribute('aria-busy','false');
    if (width === 348) await page.addStyleTag({ content: 'html{font-size:125%!important}' });
    const data = { width, height, chromium: page.context().browser().version(), frames: {} };
    const ready = async w => {
      await expect.poll(() => stage.evaluate(el => {
        const s = el.fieldGame.scene.scenes[0];
        return s.children.getByName('veil').alpha === 0 && el.fieldGame.canvas.width;
      })).toBe(w);
    };
    await ready(width);
    data.readyMs = await page.evaluate(() => window.firstReady);
    expect(data.readyMs).toBeGreaterThan(0);
    data.rgba = await stage.evaluate(async el => {
      const { textures } = el.fieldGame.scene.scenes[0];
      if (!textures.exists('grass-c1')) return null;
      const img = textures.get('grass-c1').getSourceImage();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0,0,c.width,c.height).data;
      const digest = await crypto.subtle.digest('SHA-256',rgba);
      return Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
    });
    expect(data.rgba).toBe(present ? '69d5057197d5b73e83c30db0646cbbb992ad090888108e4df67c7ba981d6d5df' : null);
    const shot = async name => {
      await page.mouse.move(0,0);
      const state = await stage.evaluate(async el => {
        const game = el.fieldGame;
        await new Promise(resolve => game.events.once('postrender', resolve));
        const { view, walk, children, cameras } = game.scene.scenes[0];
        const player = children.getByName('player');
        const cam = cameras.main;
        const p = cam.matrix.transformPoint(player.x-cam.scrollX,player.y-cam.scrollY);
        const foot = view.invert(p);
        const layer = children.getByName('clearing');
        const r = view.bounds(layer.getBounds());
        const img = window.paints.at(-1);
        const spawn = view.project(game.fieldAssets.map.spawn);
        const ground = img && [
          (r.x + img.x*r.width - spawn.x)/view.zoom, (r.y + img.y*r.height - spawn.y)/view.zoom,
          img.w*r.width/view.zoom, img.h*r.height/view.zoom
        ];
        return { ground, paints: window.paints.length, zoom: view.zoom, origin: view.origin, foot: walk.foot, target: walk.target,
          error: Math.hypot(foot.x-walk.foot.x,foot.y-walk.foot.y),
          reduced: game.effects.reduced(), font: getComputedStyle(document.documentElement).fontSize,
          tiles: children.list.filter(c=>c.depth === -1).length,
          margins: [-r.x,-r.y,r.x+r.width-game.canvas.width,r.y+r.height-game.canvas.height] };
      });
      if (present) {
        expect(state.tiles).toBe(0);
        const expected = [-560.221,-1354.643,2229.967,3454.497];
        expected.forEach((value,i)=>expect(state.ground[i]).toBeCloseTo(value,2));
      } else {
        expect(state.paints).toBe(0);
        expect(state.tiles).toBeGreaterThan(0);
      }
      expect(state.error).toBeLessThan(0.1);
      expect(Math.min(...state.margins)).toBeGreaterThan(-0.01);
      if (width === 348) expect(state.font).toBe('20px');
      const path = width + '-' + name;
      await captureScreenshot(page, evidenceDir(), path+'.png', { description: 'Forest Edge A · '+name });
      expect(JSON.parse(readFileSync(evidenceDir()+'/'+path+'.json'))).toMatchObject({
        brokenImages: [], overflowX: false, rawStatusTokens: [], document: { scrollY: 0 }
      });
      data.frames[name] = { ...state, sha256: hash(readFileSync(evidenceDir()+'/'+path+'.png')) };
    };
    const gate = id => page.getByTestId('gate-'+id);
    for (const button of [gate('arena'),gate('journey'),ui('open'),page.getByTestId('field-action')])
      await button.tap({trial:true});
    await shot('start');
    expect(data.frames.start.reduced).toBe(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => stage.evaluate(el => el.fieldGame.effects.reduced())).toBe(false);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-testid=home-field-stage]').fieldGame.scene.scenes[0].walk.foot.x > 1550);
    data.pan = await stage.evaluate(el => new Promise(resolve => {
      const game = el.fieldGame, scene = game.scene.scenes[0];
      const layer = scene.children.getByName('clearing');
      const start = scene.view.origin.x;
      let last = performance.now(), worst = 0;
      const dt = [];
      function tick() {
        const now = performance.now();
        dt.push(now-last);
        last = now;
        const camera = scene.cameras.main;
        const p = camera.matrix.transformPoint(layer.x-camera.scrollX,layer.y-camera.scrollY);
        const b = scene.view.bounds(layer.getBounds());
        worst = Math.max(worst,Math.hypot(p.x-b.x,p.y-b.y));
        if (dt.length === 60) {
          game.events.off('postrender',tick);
          resolve({ dt, shift: start-scene.view.origin.x, worst });
        }
      }
      game.events.on('postrender',tick);
    }));
    expect(data.pan.worst).toBeLessThan(0.05);
    expect(data.pan.shift).toBeGreaterThan(1);
    await shot('moving');
    await page.keyboard.up('ArrowRight');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const go = async (x,y) => {
      await stage.evaluate((el,p)=>el.fieldGame.scene.scenes[0].walk.move(p),{x,y});
      await expect.poll(frame).toMatchObject({foot:{x,y},target:null});
    };
    await go(2150,1510);
    await shot('yard');
    expect(data.frames.moving.target).not.toBeNull();
    expect(data.frames.moving.paints).toBe(data.frames.start.paints);
    expect(data.frames.yard.paints).toBe(data.frames.start.paints);
    await ui('open').tap();
    await expect(page.getByTestId(/^base-cell-/)).toHaveCount(72);
    await expect(page.locator('.base-card')).toHaveCount(4);
    await shot('editor');
    await ui('back').tap();
    await go(2408,1912);
    await shot('edge');
    await page.setViewportSize({width:height,height:width});
    await ready(height);
    await shot('turn');
    const tap = await stage.evaluate(el => el.fieldGame.scene.scenes[0].view.project({ x:2264, y:1768 }));
    expect((await frame()).foot).toMatchObject({x:2408,y:1912});
    await page.touchscreen.tap(tap.x,tap.y);
    await expect.poll(async () => {
      const { foot } = await frame();
      return Math.hypot(foot.x-2264,foot.y-1768);
    }).toBeLessThan(5);
    await page.setViewportSize({width,height});
    await ready(width);
    await go(896,760);
    await shot('return');
    expect(data.frames.return.origin).toEqual(data.frames.start.origin);
    await gate('journey').tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await gate('arena').tap();
    await expect.poll(()=>page.evaluate(()=>window.battles)).toBe(1);
    expect((await read()).placements).toEqual(yard);
    data.loaded = await Promise.all(loaded);
    expect(data.loaded).toEqual(present ? [hash(readFileSync(file)),hash(readFileSync(file))] : []);
    expect(errors).toEqual([]);
    writeFileSync(evidenceDir()+'/'+width+'.json',JSON.stringify(data,null,2));
  });
}

test('[Req 15-B2/B3] estate without local art keeps the pilot tiles and editor', async ({page,request})=>{
  const local = [];
  page.on('request',req=>{ if (req.url().includes('/__estate__/')) local.push(req.url()); });
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({ reducedMotion:'reduce' });
  const {ui,stage,frame} = await open(page,request);
  await expect(page.locator('.field-gate')).toHaveCount(2);
  const start = await frame();
  await ui('open').tap();
  await expect(page.getByTestId(/^base-cell-/)).toHaveCount(72);
  await ui('back').tap();
  await expect(ui('open')).toBeFocused();
  expect((await frame()).foot).toEqual(start.foot);
  expect(await stage.evaluate(el=>{
    const {children,textures} = el.fieldGame.scene.scenes[0];
    return !textures.exists('grass-c1') && children.list.some(c=>c.depth===-1 && c.texture.key==='grass_base_01');
  })).toBe(true);
  await captureScreenshot(page,evidenceDir(),'no-art.png',{description:'Forest Edge without local art'});
  expect(local).toEqual([]);
});
