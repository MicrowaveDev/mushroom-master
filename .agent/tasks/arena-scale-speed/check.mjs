// Run from the Mushroom root. Intercept every request without opening a listening socket.
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { freshDb, createPlayer } from '../../../tests/game/helpers.js';
import { profileRuntimeService as profile } from '../../../app/server/services/profile-runtime-service.js';
import { runRuntimeService as run } from '../../../app/server/services/run-runtime-service.js';
import { pendingReaction } from '../../../app/server/services/battle-reactions.js';
import { applyRunLoadoutPlacements, getActiveGameRun } from '../../../app/server/services/game-service.js';
if (process.env.NODE_ENV !== 'test' || process.env.DATABASE_URL) throw Error('Use test SQLite only');
const dir=resolve('.agent/cache/runs/arena-scale-speed-'+Date.now()+'/raw');
console.log(dir);

const bundle=await build({configFile:'web/vite.config.js', logLevel:'error', build:{write:false}});
const assets=new Map(bundle.output.map(x=>['/'+x.fileName,x.code??x.source]));
const browser=await chromium.launch();
try {
  const hero='kirt';
  await freshDb();
  const {player:{id},session:{sessionKey}}=await createPlayer();
  const page=await browser.newPage({viewport:{width:1498,height:775},reducedMotion:'reduce'});
  page.setDefaultTimeout(16000);
  page.on('pageerror',err=>console.error(err.message));
  await page.addInitScript(key=>{localStorage.setItem('sessionKey',key);localStorage.setItem('mushroomPreferredLang','ru')},sessionKey);
  let result, recording, queue=Promise.resolve();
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
      const {bootRun}=await import('../../../tests/game/helpers.js');
      const enemy='thalla';
      await bootRun({mushroomId:enemy});
      await query('UPDATE game_runs SET ghost_roster_json=$1 WHERE id=$2',[JSON.stringify([hero,enemy]),current.id]);
      return current;
    }
    if(path.startsWith('/api/battles/'))return recording;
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
  const stage=page.locator('.arena-stage');
  const scene=stage.locator('.arena-scene');
  async function measure(type) {
    await expect(stage.locator('.arena-hud')).toHaveCount(2);
    await expect(page.getByTestId('hint-battle')).toHaveCount(0);
    const m=await stage.evaluate(el=>{
      const rect=s=>el.querySelector(s)?.getBoundingClientRect();
      const a=rect('.arena-actor'), b=rect('.arena-play'), hud=rect('.duel-fighters'),pad=rect('.reaction-pad');
      const other=rect('[data-side=right] .arena-actor');
      const scene=rect('.arena-scene');
      return {viewport:[innerWidth,innerHeight],frame:a.width,y:a.y,floor:scene.bottom-a.bottom,
        apart:other.left-a.right,controls:innerHeight-b.bottom,above:pad?.top-hud.bottom,below:a.top-pad?.bottom};
    });
    console.log(type,JSON.stringify(m));
    expect(m.frame).toBeGreaterThanOrEqual(80);
    expect(m.apart).toBeGreaterThan(10);
    expect(m.controls).toBeGreaterThanOrEqual(0);
    if(type==='input'){
      expect(m.above).toBeGreaterThanOrEqual(0);
      expect(m.below).toBeGreaterThan(7);
    }
    if(m.viewport[0]===1498) {
      expect(m.frame).toBeCloseTo(m.viewport[1]===775?154:184,0);
      expect(m.floor).toBeCloseTo(m.viewport[1]===775?93:112,0);
    }
    return m;
  }
  async function shot(name){
    await page.screenshot({path:dir+'/'+name+'.png',clip:await page.locator('.arena-full').boundingBox()});
  }
  try{
    await page.goto('https://test.invalid/');
    await page.getByTestId('squad-'+hero).click();
    await page.getByTestId('squad-confirm').click();
    await page.locator('.prep-ready-btn').click();
    await expect(stage).toHaveAttribute('data-art','sheets');
    const before=await measure('prefix');
    await page.getByTestId('reaction-pad').waitFor();
    expect((await measure('input')).y).toBe(before.y);
    await shot('pad');
    for(const [width,height] of [[360,640],[320,568],[390,844],[1498,1080],[1498,775]]){
      await page.setViewportSize({width,height});
      await measure('input');
      if(width===320)await shot('compact');
    }
    await page.getByTestId('reaction-pad').getByRole('button',{name:/Пропустить/}).click();
    await stage.locator('.arena-hit').first().waitFor();
    expect((await measure('hit')).y).toBe(before.y);
    await expect(scene).toHaveCSS('--duration','600ms');
    await stage.locator('.replay-speed-btn').nth(1).click();
    await expect(scene).toHaveCSS('--duration','300ms');
    await expect.poll(()=>!!result.battle).toBe(true);
    const {battle}=result;
    await expect(page.getByTestId('hint-rewards')).toBeVisible({timeout:30000});
    await expect(page.locator('.arena-result .arena-actor')).toHaveCount(2);
    console.log('reward tip and both result actors present');
    const hit=battle.events.find(e=>e.type==='action'&&e.damage&&!e.reaction);
    expect(hit).toBeTruthy();
    recording={...battle,events:[battle.events[0],...Array(124).fill(hit),battle.events.at(-1)]};
    await page.emulateMedia({reducedMotion:'no-preference'});
    const now=Date.now();
    await page.clock.install({time:new Date(now-60000)});
    await page.clock.pauseAt(new Date(now));
    await page.goto('https://test.invalid/replay/'+battle.id);
    await expect(stage).toHaveAttribute('data-art','sheets');
    await expect(scene).toHaveCSS('--duration','300ms');
    await stage.locator('.replay-speed-btn').first().click();
    await page.clock.runFor(600);
    await expect(scene).toHaveAttribute('data-motion','full');
    await expect(scene.locator('[data-action=attack] .arena-actor')).toHaveCSS('animation-name','arena-lunge');
    await stage.locator('.arena-play').click();
    await measure('recording');
    await expect(scene.locator('.arena-loss')).toHaveText('−'+hit.damage);
    await shot('hit');
    await page.setViewportSize({width:320,height:568});
    await measure('recording');
    await expect(scene.locator('.arena-loss')).toBeInViewport({ratio:1});
    await page.setViewportSize({width:1498,height:775});
    await stage.locator('.arena-play').click();
    for(const [index,ms,label] of [[45,600,'4×'],[90,300,'6×'],[120,200,'8×']]){
      await page.clock.runFor((index-Number(await stage.getAttribute('data-replay-index')))*ms);
      await expect(stage).toHaveAttribute('data-replay-index',String(index));
      await expect(stage.locator('.arena-play small')).toHaveText(label);
      await expect(scene).toHaveCSS('--duration',1200/parseInt(label)+'ms');
      await expect(stage.locator('.replay-speed-boost')).toHaveCount(0);
      console.log(index,label);
    }
    await stage.locator('.replay-speed-btn').nth(1).click();
    await expect(scene).toHaveCSS('--duration','75ms');
    await expect(stage.locator('.arena-play small')).toHaveText('16×');
    await expect(stage.locator('.replay-speed-btn--active')).toHaveText('4×');
    await page.close();
  } catch(e) {console.log((await page.locator('body').innerText()).slice(0,600));throw e}
} finally { await browser.close(); }
