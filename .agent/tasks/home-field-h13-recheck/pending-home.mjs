import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { once } from 'node:events';
import { existsSync, mkdtempSync } from 'node:fs';
import { api, createSession } from '../../../tests/game/e2e-helpers.js';

process.env.SQLITE_STORAGE = mkdtempSync(process.cwd() + '/tmp/field-f-') + '/pilot.sqlite';
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'development';
process.env.HOME_FIELD_ENABLED = "true";
process.env.HOME_FIELD_FORCE_FALLBACK = 'false';
process.env.HOME_FIELD_RENDERER = 'phaser';
const { createApp } = await import('../../../app/server/create-app.js');
const backend = await createApp();
const app = express();
const dist = 'tmp/closed-pilot/dist';
let ordinary = false;
app.use((req, res, next) => ordinary ? backend(req, res, next) : next());
app.use(express.static(dist));
app.get(/^\/(?!api\/)[^.]*$/, (_, res) => res.sendFile('index.html', { root: dist }));
app.use(backend);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: puppeteer.executablePath() });


import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
try {
 for(const [width,height] of [[375,667],[390,844],[1440,900]]) for(const selected of [false,true]){
  const page=await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720});
  await page.route('https://**',r=>r.abort());
  const user=await createSession(page.request,{telegramId:65200+width+Number(selected)*5000});
  if(selected)await api(page.request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(k=>localStorage.setItem('sessionKey',k),user.sessionKey);
  const writes=[];
  page.on('request',r=>{if(r.method()!=='GET') writes.push(new URL(r.url()).pathname)});
  const gate=async path=>{
   let release;
   const held=new Promise(resolve=>{release=resolve});
   await page.route('**/api/'+path,async route=>{await held; await route.continue();},{times:1});
   return {release,request:page.waitForRequest('**/api/'+path)};
  };
  const first=await gate('bootstrap'),lists=await gate('friends');
  const state=async phase=>{
    await page.waitForTimeout(450);
    const classic=await page.getByTestId('home-screen').isVisible();
    const action=await page.getByTestId('home-start-run').isVisible();
    const rows=await page.locator('.home-character-row:visible').count();
    const fields=await page.locator('canvas').count();
    console.log('STATE',JSON.stringify({width,selected,phase,classic,action,rows,fields,writes}));
    if(phase==='bootstrap')assert(!classic&&!action&&!rows&&!fields);
    if(phase==='friends')await captureScreenshot(page,'.agent/tasks/home-field-h13-recheck/raw/pending-home',width+'-'+selected+'.png',{fullPage:false,description:'Valid bootstrap received, friends request still pending'});
  };
  await page.goto('/home',{waitUntil:'domcontentloaded'});
  try{await first.request;await state('bootstrap')}finally{first.release()}
  try{await lists.request;await state('friends')}finally{lists.release()}
  await page.waitForLoadState('networkidle');
  await state('done');
  assert(!writes.some(s=>s.includes('/active-character')||s.includes('/game-run/start')));
  await page.context().close();
 }
}finally{await browser.close();server.close()}
