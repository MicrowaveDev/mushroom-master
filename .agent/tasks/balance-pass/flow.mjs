// Run from the Mushroom root. Intercept every request without opening a listening socket.
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freshDb, createPlayer } from '../../../tests/game/helpers.js';
import { profileRuntimeService as profile } from '../../../app/server/services/profile-runtime-service.js';
import { runRuntimeService as run } from '../../../app/server/services/run-runtime-service.js';
import { pendingReaction } from '../../../app/server/services/battle-reactions.js';
import { getBattle, applyRunLoadoutPlacements, getActiveGameRun } from '../../../app/server/services/game-service.js';
import { getStarterPreset } from '../../../app/server/game-data.js';
const dir=dirname(fileURLToPath(import.meta.url));

const bundle=await build({configFile:'web/vite.config.js', logLevel:'error', build:{write:false}});
const assets=new Map(bundle.output.map(x=>['/'+x.fileName,x.code??x.source]));
const browser=await chromium.launch();
try {
for(const hero of process.argv.slice(2)) {
  await freshDb();
  const {player:{id},session:{sessionKey}}=await createPlayer();
  const page=await browser.newPage({viewport:{width:360,height:640},reducedMotion:'reduce'});
  page.setDefaultTimeout(16000);
  page.on('pageerror',err=>console.error(err.message));
  await page.addInitScript(key=>{localStorage.setItem('sessionKey',key);localStorage.setItem('mushroomPreferredLang','ru')},sessionKey);
  let result, queue=Promise.resolve();
  async function api(path,body) {
    if(path==='/api/artifact-loadout'){
      const active=await getActiveGameRun(id,body.mushroomId);
      await applyRunLoadoutPlacements(id,active.id,body.items,{expectedRound:body.roundNumber,expectedLoadoutRevision:body.loadoutRevision});
      return getActiveGameRun(id,body.mushroomId);
    }
    if(path==='/api/bootstrap') {
      const data=await profile.getBootstrap(id,{});
      return {...data,battleReactions:true,pendingReaction:await pendingReaction(id,data.activeGameRun?.id)};
    }
    if(path==='/api/active-character') return profile.setActiveCharacter(id,body.mushroomId);
    if(path==='/api/game-run/start') {
      const current=await run.startRun(id,body);
      const {query}=await import('../../../app/server/db.js');
      const {bootRun,seedRunLoadout}=await import('../../../tests/game/helpers.js');
      const enemy=['lomie','kirt'].includes(hero)?'thalla':'kirt';
      const other=await bootRun({mushroomId:enemy});
      await query('UPDATE game_runs SET ghost_roster_json=$1 WHERE id=$2',[JSON.stringify([hero,enemy]),current.id]);
      if(hero==='lomie') await seedRunLoadout(other.playerId,other.run.id,[0,1,2].map(x=>({artifactId:'loam_scale',x,y:0})));
      return current;
    }
    if(path==='/api/settings') return profile.updateSettings(id,body);
    if(path.startsWith('/api/game-run/')){
      const runId=path.split('/')[3];
      if(path.endsWith('/ready')) return result=await run.resolveRound(id,runId,body);
      return run.getRun(id,runId);
    }
    if(['/api/app-config','/api/wiki/home'].includes(path))return {};
    if(['/api/friends','/api/leaderboard'].includes(path))return [];
    throw Error(path);
  }
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.hostname!=='test.invalid')return route.abort();
    if(path.startsWith('/api/')) {
      try {
        const response=queue.then(()=>api(path,req.postDataJSON()??{}));
        queue=response.catch(()=>{});
        return await route.fulfill({json:{success:true,data:await response}});
      }
      catch(e){console.error(path,e.message);return route.fulfill({status:404,json:{success:false}})}
    }
    const key=req.resourceType()==='document'?'/index.html':path;
    if(assets.has(key)){
      const ext=key.split('.').at(-1);
      return route.fulfill({body:Buffer.from(assets.get(key)),contentType:({js:'application/javascript',css:'text/css',html:'text/html',png:'image/png',webp:'image/webp',woff2:'font/woff2'})[ext]});
    }
    const file=resolve('web/public','.'+path);
    if(file.startsWith(resolve('web/public')+'/')&&existsSync(file))return route.fulfill({path:file});
    console.error('missing',path);return route.abort();
  });
  async function shot(name,button) {
    if(button) {
      await expect(button).toBeInViewport({ratio:1});
      await button.click({trial:true});
    }
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.images].every(i=>!i.getClientRects().length||i.complete&&i.naturalWidth>0))).toBe(true);
    await page.screenshot({path:dir+'/'+hero+'-'+name+'.png'});
  }
  try{
    await page.goto('https://test.invalid/');
    await page.getByTestId('squad-'+hero).click();
    const confirm=page.getByTestId('squad-confirm');
    await shot('selection',confirm);
    await confirm.click();
    const ready=page.locator('.prep-ready-btn');
    await shot('prep',ready);
    await page.reload();
    await shot('return',ready);
    const areas=[];
    for(const {artifactId} of getStarterPreset(hero)){
      const piece=page.locator('.artifact-piece[data-artifact-id="'+artifactId+'"]').first();
      await expect(piece).toBeInViewport({ratio:1});
      areas.push(await piece.boundingBox());
    }
    expect(areas[0].x+areas[0].width).toBeLessThanOrEqual(areas[1].x);
    expect(areas[0].y).toBe(areas[1].y);
    await ready.click();
    await page.getByTestId('reaction-pad').waitFor();
    await expect(page.locator('.arena header').first()).not.toContainText('Броня слабеет');
    await shot('reaction');
    await page.getByTestId('reaction-pad').getByRole('button',{name:/Пропустить/}).click();
    await page.locator('.arena .replay-speed-btn').last().click();
    if(hero==='lomie'){
      await expect(page.locator('.arena header').first()).toContainText('Броня слабеет',{timeout:20000});
      await shot('live');
    }
    await page.locator('.replay-result-button-full').waitFor({timeout:30000});
    console.log(hero,(await page.locator('body').innerText()).slice(-400));
    await shot('result',page.locator('.replay-result-button-full'));
    await expect(page.getByTestId('replay-rewards')).toBeVisible();
    if(hero==='lomie'){
      const hit=result.battle.events.findIndex(e=>e.armorWear);
      expect(hit).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await page.locator('.arena-log-toggle').click();
      await page.locator('.turn-stamp select').selectOption(String(hit));
      await expect(page.getByTestId('battle-log')).toContainText('Износ брони');
      await shot('wear');
    }
    expect((await getBattle(result.battle.id,id)).events).toEqual(result.battle.events);
    await page.close();
  } catch(e) {console.log((await page.locator('body').innerText()).slice(0,600));throw e}
}
} finally { await browser.close(); }
