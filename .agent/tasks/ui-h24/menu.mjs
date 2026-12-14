import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import {once} from 'node:events';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createSession,api} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
const r='.agent/tasks/ui-h24/raw',root=r+'/stage/tmp/playwright-4764/dist';
assert(!existsSync('.env')&&!process.env.DATABASE_URL&&!existsSync(r+'/reviewed.sha256'));
Object.assign(process.env,{NODE_ENV:'development',HOME_FIELD_ENABLED:'true',HOME_FIELD_RENDERER:'phaser',SQLITE_STORAGE:process.cwd()+'/tmp/menu-'+Date.now()+'.sqlite'});
const {createApp}=await import('../../../app/server/create-app.js');
const app=express();
app.use(express.static(root));
app.get('/home',(_,res)=>res.sendFile('index.html',{root}));
app.use(await createApp());
const server=app.listen(4764,'127.0.0.1');
await once(server,'listening');
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try{
 for(const size of ['mobile','desktop']){
 const name='menu-'+size+'.json',folder='-.agent/tasks/home-field-g3/raw/controls/';
 const prior=JSON.parse(readFileSync(r+'/playground'+folder+name));
 const control=JSON.parse(readFileSync(r+'/full'+folder+name));
 assert(!control.brokenImages.length);
 const p=await browser.newPage({baseURL:'http://127.0.0.1:4764',viewport:prior.viewport});
 await p.route('https://**',route=>route.abort());
 const u=await createSession(p.request,{telegramId:9464+Number(size==='desktop')});
 await api(p.request,u.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await p.addInitScript(key=>localStorage.sessionKey=key,u.sessionKey);
 await p.goto('/home?field=1');
 await expect(p.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false',{timeout:15000});
 for(let pass=0;pass<2;pass++){
 await p.getByTestId('field-menu').press('Enter');
 const rows=await p.locator('dialog[open]').evaluate(async d=>{
 const items=[...d.querySelectorAll('img')];
 const rows=items.map(i=>({src:i.src,initial:i.naturalWidth}));
 await Promise.all([...items.map(i=>i.decode()),...d.getAnimations({subtree:true}).map(a=>a.finished)]);
 return rows.map((row,i)=>({...row,width:items[i].naturalWidth}));
 });
 console.log(size,pass,JSON.stringify(rows));
 assert(rows.length>=8&&rows.every(x=>x.width>0));
 assert(prior.brokenImages.every(img=>rows.some(x=>x.src===img.src)));
 await captureScreenshot(p,r+'/menu',size+'-'+pass+'.png',{description:'Menu after decoding all icons',fullPage:false});
 await p.keyboard.press('Escape');
 await expect(p.getByTestId('field-menu')).toBeFocused();
 }
 await p.close();
 }
}finally{await browser.close();server.close()}
