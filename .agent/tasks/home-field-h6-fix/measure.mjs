import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import express from 'express';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { api } from '../../../tests/game/e2e-helpers.js';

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
import { tutorialJourney } from '../../../tests/game/tutorial-journey.js';
assert(process.cwd().includes('/home-field.'));
try {
 const before = process.argv[2] === 'before';
 for (const [width,height,lang] of [[390,844,'ru'],[1280,800,'en'],[1440,900,'en'],[375,667,'ru']]) {
   const page = await browser.newPage({baseURL,viewport:{width,height},hasTouch:width<720,reducedMotion:'reduce'});
   await page.route('https://**',route=>route.abort());
   try {
     await tutorialJourney(page, page.request, lang, {before});
   } finally { await page.close(); }
 }
} finally { await browser.close();server.close(); }
