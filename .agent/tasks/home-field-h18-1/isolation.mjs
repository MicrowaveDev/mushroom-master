import { chromium, expect } from '@playwright/test';
import puppeteer from 'puppeteer';
import { once } from 'node:events';
import express from 'express';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import { createSession, api } from '../../../tests/game/e2e-helpers.js';

const job = 'after';
assert(!existsSync('.env'));

Object.assign(process.env, { NODE_ENV:'development', HOME_FIELD_ENABLED:'true', HOME_FIELD_RENDERER:'phaser',
  HOME_FIELD_FORCE_FALLBACK:'false', DATABASE_URL:'', SQLITE_STORAGE:process.cwd()+'/tmp/'+job+'-'+Date.now()+'.sqlite' });
const { createApp } = await import('../../../app/server/create-app.js');
const backend = await createApp();
const browser = await chromium.launch({ executablePath:puppeteer.executablePath() });
try {
  for (const root of ['web/dist','tmp/closed-pilot/dist']) {
    const app = express();
    app.use(express.static(root));
    app.get(/^\/(?!api\/)[^.]*$/, (_,res) => res.sendFile('index.html',{root}));
    app.use(backend);
    const server = app.listen(4811,'127.0.0.1');
    await once(server,'listening');
    try {
      for (const lang of ['ru','en']) {
        const page = await browser.newPage({ baseURL:'http://127.0.0.1:4811', hasTouch:true, reducedMotion:'reduce' });
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const { sessionKey } = await createSession(page.request,{telegramId:18180+Number(lang==='ru'),tutorialEnabled:false});
        await api(page.request,sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
        {
          await page.addInitScript(key => localStorage.setItem('sessionKey',key),sessionKey);
          for (const flag of root === 'web/dist' ? ['ordinary'] : ['forceFallback','unsupported','disabled']) {
            await page.route('**/api/bootstrap',async route => {
              const response = await route.fetch(), json = await response.json();
              if (flag === 'forceFallback') json.data.homeField.forceFallback=true;
              if (flag === 'unsupported') json.data.activeMushroomId=json.data.activeCharacterId='kirt';
              if (flag === 'disabled') json.data.homeField.enabled=false;
              await route.fulfill({response,json});
            },{times:1});
            await page.goto('/home');
            await page.getByTestId('home-screen').waitFor();
            await expect(page.locator('canvas,.field-index,.workshop,.arena')).toHaveCount(0);
            console.log(lang,flag,'Classic PASS');
          }
        }
        if (root !== 'web/dist') {
          await page.goto('/home');
          await page.locator('canvas').waitFor();
          await expect(page.locator('canvas')).toHaveCount(1);
          assert.equal(new URL(page.url()).search,'');
          await expect(page.locator('.recap-fitting,.recap-frame')).toHaveCount(0);
          console.log(lang,'closed pilot PASS',page.url());
        }
        assert.deepEqual(errors,[]);
        await page.close();
      }
    } finally { server.close(); }
  }
} finally { await browser.close(); }
