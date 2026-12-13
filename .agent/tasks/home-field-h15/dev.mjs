import {chromium,expect} from '@playwright/test';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import net from 'node:net';
import {api,createSession} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';

assert(process.cwd().includes('/h15.') && !existsSync('.env'));
for(const port of [4174,3478]){
  const server=net.createServer().listen(port,'127.0.0.1');
  await once(server,'listening');
  server.close();
}
const baseURL='http://127.0.0.1:4174';
const db=process.cwd()+'/tmp/dev.sqlite';
const stack=spawn('npm',['run','game:start'],{detached:true,stdio:'ignore',env:{...process.env,PORT:'3478',VITE_BACKEND_ORIGIN:'http://127.0.0.1:3478',SQLITE_STORAGE:db}});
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
  await page.emulateMedia({ reducedMotion:"reduce" });
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-recipes').click();
  for(const item of [page.getByTestId('book-wiki'),page.getByTestId('book-recipes'),page.getByRole('searchbox'),page.getByRole('combobox')]){
    await page.keyboard.press('Tab');
    await expect(item).toBeFocused();
  }
  await page.keyboard.press('f');
  await expect(page.getByRole('combobox')).toHaveValue('fusion');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('book-portal_cut_sickle')).toBeFocused();
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.getByRole('combobox')).toHaveCSS('font-family',/Woodland Nunito/);
  await captureScreenshot(page,process.argv[2],'keyboard.png',{fullPage:false});
  await page.keyboard.press('Enter');
  await page.locator('.book-paper:visible h3').waitFor();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('book-portal_cut_sickle')).toBeFocused();
  console.log('game:start /home?field=1 tab order, filter, recipe, Escape PASS');
}finally{
  await browser?.close();
  process.kill(-stack.pid,'SIGTERM');
}
