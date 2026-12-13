// Run the unchanged four session cases against both real outputs without rebuilding.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import express from 'express';
assert(process.cwd().includes('/h13r.') && !existsSync('.env'));
process.env.SQLITE_STORAGE = mkdtempSync(process.cwd()+'/tmp/stale-')+'/sessions.sqlite';
process.env.DATABASE_URL='';
process.env.NODE_ENV='development';
process.env.HOME_FIELD_ENABLED='true';
process.env.HOME_FIELD_FORCE_FALLBACK='false';
process.env.HOME_FIELD_RENDERER='phaser';
const {createApp}=await import('../../../app/server/create-app.js');
const backend=await createApp();
for (const [name,root] of [['pilot','tmp/closed-pilot/dist'],['ordinary','web/dist']]) {
  const app=express();
  app.use(express.static(root));
  app.get(/^\/(?!api\/)[^.]*$/,(_,res)=>res.sendFile('index.html',{root}));
  app.use(backend);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const baseURL='http://127.0.0.1:'+server.address().port;
    const child=spawn('node_modules/.bin/playwright',['test','--config=.agent/tasks/home-field-h13-recheck/playwright.config.mjs'],{stdio:'inherit',env:{...process.env,H13_ORIGIN:baseURL}});
    const [code]=await once(child,'exit');
    assert.equal(code,0);
    console.log('SESSION PASS',name);
  } finally { server.close(); }
}
