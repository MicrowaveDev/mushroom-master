import { DatabaseSync } from 'node:sqlite';
import { test, expect } from '@playwright/test';
import { artifacts } from '../../app/server/game-data.js';
import { api, createSession, resetDevDb, waitForPrepReady } from './e2e-helpers.js';
import { assertNoHorizontalOverflow, captureScreenshot } from './screenshot-capture.js';

test.use({ hasTouch: true });

async function seed(request, page, seam = false) {
  await resetDevDb(request);
  const { sessionKey } = await createSession(request, { telegramId: 51038, tutorialEnabled: false });
  const call = (path, method, data) => api(request, sessionKey, path, method, data);
  await call('/api/settings', 'POST', { lang: 'ru' });
  await call('/api/active-character', 'PUT', { mushroomId: 'thalla' });
  const run = await call('/api/game-run/start', 'POST', { mode: 'solo' });
  await call('/api/dev/game-run/'+run.id+'/force-shop','POST',{
    artifactIds:['stone_cap','spore_needle','root_shell','burning_cap','mycelium_wrap']
  });
  const id = process.env.MUSHROOM_CAPTURE_RUN;
  expect(id).toMatch(/^[a-f0-9]{32}$/);
  const db = new DatabaseSync('.agent/cache/runtime/' + id + '/game.sqlite');
  try {
    const table = 'game_run_loadout_items';
    db.prepare(`DELETE FROM ${table} WHERE game_run_id=? AND artifact_id!='starter_bag'`).run(run.id);
    const insert = db.prepare(`INSERT INTO ${table} (id, game_run_id, player_id, round_number, artifact_id,
      x,y,width,height,sort_order,purchased_round,fresh_purchase,active,rotated,created_at)
      SELECT ?,game_run_id,player_id,1,?,?,?,?,?,?,1,0,?,?,created_at FROM ${table}
      WHERE game_run_id=? AND artifact_id='starter_bag'`);
    const layout = [
      ['hollow_log',3,0], ['birchbark_hook',3,1,1], ['mycelium_vine',3,2], ['amber_satchel',0,3],
      ['spore_lash',0,0], ['spore_needle',1,0], ['sound_eater_velvet',2,0,1], ['burning_cap',0,1],
      ['sporeblade',3,1], ['living_bark_latch',4,1], ['fang_whip',3,0], ['amber_fang',5,0],
      ...(seam ? [['mycelium_wrap',3,2]] : [['void_cocoon_spore',3,2], ['voidglass_pauldron',4,2]]),
      ['loam_scale',2,2]
    ];
    layout.forEach(([key,x,y,turn=0], index) => {
      const { width, height, family } = artifacts.find(a => a.id === key);
      const swap = family !== 'bag' && turn === 1;
      insert.run('hook-'+index, key, x, y, swap ? height : width, swap ? width : height,
        index+1, Number(family === 'bag'), turn, run.id);
    });
  } finally { db.close(); }
  await page.addInitScript(key => {
    localStorage.setItem('sessionKey',key);
    localStorage.setItem('mushroomPreferredLang','ru');
  }, sessionKey);
  await page.goto('/prep');
  await waitForPrepReady(page);
  await expect(page.locator('#entry-splash')).toHaveCount(0);
  return async () => (await call('/api/bootstrap')).activeGameRun.loadoutItems;
}

for (const [width,height] of [[1280,800],[375,667],[320,568]]) {
  test('[Req 2-H] loaded hook at '+width, async ({page,request}) => {
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    page.setDefaultTimeout(4500);
    const rows = await seed(request,page);
    const grid = page.getByTestId('unified-grid');
    const cell = (x,y) => grid.locator('[data-cell-x="'+x+'"][data-cell-y="'+y+'"]');
    const piece = id => grid.locator('[data-backpack-row-id="hook-'+id+'"] .artifact-piece');
    const activate = el => width > 860 ? el.click() : el.tap();
    const move = page.getByTestId('backpack-move');
    const menu = page.getByTestId('backpack-context-menu');
    const shot = async (name,description) => {
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, process.env.WORKSHOP_OUTPUT || '.agent/tasks/workshop-hook/raw',
        name+'-'+width+'.png',{fullPage:false,preserveScroll:true,description});
    };
    const saves = [];
    page.on('request', req => {
      if (req.method() === 'PUT' && req.url().endsWith('/api/artifact-loadout')) saves.push(req.postDataJSON());
    });
    await expect(grid.locator('.cell')).toHaveCount(36);
    await shot('full','Four bags with all four hook cells occupied');
    await expect(page.locator('.active-bags-bar')).toHaveCount(0);
    const bagAction = page.getByTestId('backpack-bag-context');
    await activate(piece(8));
    await expect(menu).toHaveAttribute('aria-label','Споровый Клинок');
    await expect(bagAction).toContainText('Берестяной Крюк');
    await expect(bagAction).toBeInViewport({ratio:1});
    expect((await bagAction.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.getByTestId('backpack-sell')).toBeInViewport({ratio:1});
    await shot('item','Item actions include the underlying full hook');
    await activate(bagAction);
    await expect(menu).toHaveAttribute('aria-label','Берестяной Крюк');
    await expect(move).toBeFocused();
    await shot('bag','Full hook selected from the item');
    await activate(move);
    await page.keyboard.press('Escape');
    expect(saves).toHaveLength(0);
    await activate(piece(13));
    await activate(move);
    await activate(cell(1,3));
    await expect.poll(async () => (await rows()).find(r=>r.id==='hook-13').x).toBe(1);
    const occupied = cell(3,1), empty = cell(4,2);
    await expect(occupied).toHaveCSS('background-color','rgba(36, 61, 69, 0.83)');
    await expect(empty).toHaveCSS('background-color','rgba(57, 86, 96, 0.34)');
    await expect(occupied).toHaveCSS('border-top-color','rgb(189, 169, 121)');
    await expect(piece(8)).toHaveCSS('opacity','1');
    const board = await grid.boundingBox();
    const rail = await page.locator('.artifact-container-zone').boundingBox();
    expect(rail.x).toBeGreaterThanOrEqual(board.x+board.width-1);
    const ready = page.locator('.prep-ready-btn');
    expect((await ready.boundingBox()).y).toBeGreaterThanOrEqual(board.y+board.height);
    await ready.click({trial:true});
    await shot('two','Two single items on the rotated hook after moving the vertical item to Amber');
    await activate(cell(4,2));
    await expect(menu).toContainText('Берестяной Крюк');
    await activate(move);
    await expect(page.getByTestId('bag-move-hint')).toBeVisible();
    await shot('choose','The anchor hint and full board stay visible during Move');
    const before = await rows();
    await activate(cell(5,5));
    await expect(menu).toContainText('за край');
    await page.waitForTimeout(250); // Let Chromium's native tap highlight fade.
    await shot('invalid','Out-of-bounds destination explains the rejection');
    await page.keyboard.press('Escape');
    expect(await rows()).toEqual(before);
    expect(saves).toHaveLength(1);
    await piece(9).press('Enter');
    await move.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(bagAction).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(move).toBeFocused();
    await page.keyboard.press('Enter');
    await cell(2,3).press('Enter');
    await expect(menu).toContainText('место занято');
    await page.keyboard.press('Escape');
    expect(saves).toHaveLength(1);
    await activate(cell(4,2));
    await activate(move);
    await activate(cell(4,3));
    await expect.poll(async () => (await rows()).find(r=>r.id==='hook-1').x).toBe(4);
    await page.reload();
    await waitForPrepReady(page);
    await expect(page.locator('#entry-splash')).toHaveCount(0);
    await shot('moved','Hook and contents after reload');
    expect(saves).toHaveLength(2);
    const after = await rows();
    const moved = ['hook-1','hook-8','hook-9'];
    expect(after.filter(r=>!moved.includes(r.id))).toEqual(before.filter(r=>!moved.includes(r.id)));
    expect(after.filter(r=>moved.includes(r.id))).toMatchObject([
      {id:'hook-1',x:4,y:3,rotated:1}, {id:'hook-8',x:4,y:3}, {id:'hook-9',x:5,y:3}
    ]);
  });
}

test('[Req 2-H] a seam goes to stock once and Auto carries both contained items back', async ({page,request}) => {
  await page.setViewportSize({width:375,height:667});
  const rows = await seed(request,page,true);
  const grid = page.getByTestId('unified-grid');
  await grid.locator('[data-backpack-row-id="hook-12"] .artifact-piece').tap();
  const bags = page.getByTestId('backpack-bag-context');
  await expect(bags).toHaveCount(2);
  await bags.filter({hasText:'Берестяной Крюк'}).tap();
  await page.getByTestId('backpack-move').tap();
  await grid.locator('[data-cell-x="4"][data-cell-y="3"]').tap();
  const stock = page.locator('.container-item');
  await expect(stock).toHaveCount(1);
  await expect(stock).toHaveAttribute('data-backpack-row-id','hook-12');
  await page.reload();
  await waitForPrepReady(page);
  await expect(page.locator('#entry-splash')).toHaveCount(0);
  await expect(stock).toHaveCount(1);
  const persisted = await rows();
  expect(persisted.find(r=>r.id==='hook-12')).toMatchObject({x:-1,y:-1,width:2,height:1});
  expect(persisted.filter(r=>['hook-8','hook-9'].includes(r.id))).toMatchObject([{x:4,y:3},{x:5,y:3}]);
  await captureScreenshot(page, process.env.WORKSHOP_OUTPUT || '.agent/tasks/workshop-hook/raw',
    'seam-375.png',{fullPage:false,preserveScroll:true,description:'Only the spanning wrap in Stock, two items moved on the hook'});
  await grid.locator('[data-cell-x="5"][data-cell-y="4"]').tap();
  await page.getByTestId('backpack-auto-place').tap();
  await expect.poll(async () => (await rows()).filter(r=>['hook-8','hook-9'].includes(r.id)))
    .toMatchObject([{x:3,y:1},{x:4,y:1}]);
  await expect(stock).toHaveCount(1);
});

for (const seam of [false, true]) {
  const width = seam ? 1280 : 375;
  test('[Req 2-H] loaded bag rotation with ' + (seam ? 'spanning wrap' : 'vertical pauldron'), async ({ page, request }) => {
    await page.setViewportSize({ width, height: seam ? 800 : 667 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    const rows = await seed(request, page, seam);
    const before = await rows();
    const grid = page.getByTestId('unified-grid');
    const activate = el => seam ? el.click() : el.tap();
    const piece = id => grid.locator('[data-backpack-row-id="hook-' + id + '"] .artifact-piece');
    const cell = (x, y) => grid.locator('[data-cell-x="' + x + '"][data-cell-y="' + y + '"]');
    const writes = [];
    page.on('request', req => {
      if (req.method() === 'PUT' && req.url().endsWith('/api/artifact-loadout')) writes.push(req.postDataJSON());
    });
    const shot = async (name, description) => {
      await assertNoHorizontalOverflow(page);
      await captureScreenshot(page, process.env.WORKSHOP_OUTPUT || '.agent/tasks/workshop-turn/raw',
        name + '-' + width + '.png', { fullPage: false, preserveScroll: true, description });
    };
    const draft = async () => {
      await activate(piece(8));
      await activate(page.getByTestId('backpack-bag-context'));
      await activate(page.getByTestId('backpack-rotate'));
      await expect(page.getByTestId('backpack-context-menu')).toContainText('Повернуто');
      await activate(page.getByTestId('backpack-move'));
    };
    await shot('original', 'Rotated hook before a blocked turn, original contents and empty Stock');
    await draft();
    await page.keyboard.press('Escape');
    expect(await rows()).toEqual(before);
    await draft();
    await activate(cell(5, 5));
    await expect(page.getByTestId('backpack-context-menu')).toContainText('за край');
    expect(writes).toHaveLength(0);
    expect(await rows()).toEqual(before);
    await activate(page.getByTestId('backpack-move'));
    await activate(cell(0, 4));
    const read = async id => (await rows()).find(row => row.id === 'hook-' + id);
    await expect.poll(() => read(1)).toMatchObject({ x: 0, y: 4, rotated: 2 });
    expect(writes).toHaveLength(1);
    await page.reload();
    await waitForPrepReady(page);
    await expect(page.locator('#entry-splash')).toHaveCount(0);
    expect(await read(8)).toMatchObject({ x: 2, y: 4, rotated: 1 });
    expect(await read(9)).toMatchObject({ x: 2, y: 5, rotated: 1 });
    await expect(piece(8).locator('.artifact-figure-bitmap')).toHaveCSS('transform', /^matrix\(0, 1, -1, 0,/);
    const stock = page.locator('.container-item');
    if (seam) {
      await expect(stock).toHaveCount(1);
      await expect(stock).toHaveAttribute('data-backpack-row-id', 'hook-12');
      expect(await read(12)).toMatchObject({ x: -1, y: -1, rotated: 0, width: 2, height: 1 });
    } else {
      await expect(stock).toHaveCount(0);
      expect(await read(12)).toEqual(before.find(row => row.id === 'hook-12'));
      expect(await read(13)).toMatchObject({ x: 0, y: 5, rotated: 1, width: 2, height: 1 });
    }
    await shot('turned', seam ? 'Only the spanning wrap is in Stock after reload' :
      'All three items turned with the hook, including the horizontal pauldron, after reload');
  });
}

test('[Req 2-H] loaded bag rotation in place returns the pauldron after four turns', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  const rows = await seed(request, page);
  const grid = page.getByTestId('unified-grid');
  const item = grid.locator('[data-backpack-row-id="hook-13"] .artifact-piece');
  await item.tap();
  await page.getByTestId('backpack-move').tap();
  await grid.locator('[data-cell-x="1"][data-cell-y="3"]').tap();
  const pauldron = async () => (await rows()).find(row => row.id === 'hook-13');
  await expect.poll(pauldron).toMatchObject({ x: 1, y: 3 });
  const start = await rows();
  for (const [rotated, x, y, width, height] of [
    [1, 0, 4, 2, 1], [2, 0, 3, 1, 2], [3, 0, 3, 2, 1], [0, 1, 3, 1, 2]
  ]) {
    await item.tap();
    await page.getByTestId('backpack-bag-context').tap();
    await page.getByTestId('backpack-rotate').tap();
    await expect.poll(pauldron).toMatchObject({ x, y, width, height, rotated });
    await expect(page.locator('.container-item')).toHaveCount(0);
    const bitmap = item.locator('.artifact-figure-bitmap');
    const angle = await bitmap.evaluate(el => {
      const matrix = new DOMMatrix(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform);
      return (Math.round(Math.atan2(matrix.b, matrix.a) * 2 / Math.PI) + 4) % 4;
    });
    expect(angle).toBe(rotated);
    if (rotated === 3) await captureScreenshot(page, process.env.WORKSHOP_OUTPUT || '.agent/tasks/workshop-turn/raw',
      'in-place-375.png', { fullPage: false, preserveScroll: true,
        description: 'Third clockwise turn of Amber in place. The pauldron occupies its top row and Stock stays empty.' });
  }
  await page.reload();
  await waitForPrepReady(page);
  expect(await rows()).toEqual(start);
});
