import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import net from 'node:net';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';

assert(process.cwd().includes('/h16.') && !existsSync('.env'));
for(const port of [4174,3488]){
  const server=net.createServer().listen(port,'127.0.0.1');
  await once(server,'listening');
  server.close();
}
const baseURL='http://127.0.0.1:4174';
const db=process.cwd()+'/tmp/dev.sqlite';
const stack=spawn('npm',['run','game:start'],{detached:true,stdio:'ignore',env:{...process.env,PORT:'3488',VITE_BACKEND_ORIGIN:'http://127.0.0.1:3488',SQLITE_STORAGE:db}});
let browser;
try{
  await expect.poll(()=>fetch(baseURL).then(r=>r.ok).catch(()=>false),{timeout:30000}).toBe(true);
  assert(existsSync(db));
  browser=await chromium.launch({executablePath:puppeteer.executablePath()});
  const page=await browser.newPage({baseURL,viewport:{width:375,height:667}});
  const {sessionKey}=await createSession(page.request,{});
  await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(key=>{localStorage.setItem('sessionKey',key);localStorage.setItem('mushroomPreferredLang','en')},sessionKey);
  await page.goto("/home?field=1");
  await page.locator('[data-testid=home-field-stage][aria-busy=false]').waitFor();
  await page.emulateMedia({ reducedMotion:"reduce" });
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-friends').click();
  await page.locator('.friends-add-input').waitFor();
  for(const selector of ['[data-tab=friends]','[data-tab=leaderboard]','[data-tab=notifications]','.friends-code-pill','.friends-icon-btn','.friends-add-input','.friends-add-submit']){
    await page.keyboard.press('Tab');
    await expect(page.locator(selector)).toBeFocused();
  }
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('.friends-add-submit')).toHaveCSS('font-family',/Woodland Nunito/);
  await captureScreenshot(page,process.argv[2],'keyboard.png',{fullPage:false,description:'English Friends, empty roster, keyboard focus on Add'});
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-friends')).toBeFocused();
  console.log('game:start /home?field=1 tab order and Escape PASS');
}finally{
  await browser?.close();
  process.kill(-stack.pid,'SIGTERM');
}
