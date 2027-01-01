import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import { approve, images, listScenes, openScenes } from './scenes.js';
import { save } from './scene-pair.js';
import { retiredScenes } from '../../../tests/game/qa-matrix.js';

export async function showScenes(page, db, rows = listScenes(db)) {
  await page.setContent(`<!doctype html><html lang="en"><title>Scene review</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
  <style>
    *{box-sizing:border-box}body{margin:0;background:#11161e;color:#eef3fa;font:16px/1.45 system-ui}
    header{background:#1b2330;border-bottom:1px solid #394658;padding:16px}
    section,main{max-width:1280px;margin:auto}section{display:grid;gap:12px}
    h1{font-size:18px;margin:0}small{float:right;color:#b9c9de;font-weight:400}
    select,button{background:#263346;color:inherit;font:inherit;border:1px solid #637790;
      border-radius:8px;min-height:44px;padding:6px 10px}select{width:100%;min-width:0}
    section{grid-template-columns:minmax(0,1fr)}nav{display:flex;gap:6px}
    button{cursor:pointer;flex:1}button[aria-pressed=true]{background:#ade4d0;color:#102621}
    button:disabled{color:#97a9bd;cursor:default;border-color:#435063}
    :focus-visible{outline:3px solid #f4c577;outline-offset:2px}
    output{color:#ade4d0}p{color:#c6d3e2;margin:0;overflow-wrap:anywhere;font-size:14px}
    img{display:block;max-width:100%;max-height:72vh;margin:16px auto}img[hidden]{display:none}
    @media(min-width:800px){section{grid-template-columns:minmax(0,1fr) 340px;align-items:center}
      h1,div{grid-column:1/-1}}
  </style>
  <header><section><h1>Scene review <small>Esc to close</small></h1>
    <select aria-label="Scene" data-testid="scene"></select>
    <nav aria-label="Image"><button data-testid="latest">Latest</button>
    <button data-testid="baseline">Baseline</button><button data-testid="diff">Diff</button></nav>
    <div><output data-testid="status"></output><p></p></div>
  </section></header><main><img hidden data-testid="image"></main></html>`);
  await page.exposeFunction('loadScene', index => {
    const row = images(db, rows[index]);
    return Object.fromEntries(Object.entries(row).map(([name,bytes]) =>
      [name, bytes && 'data:image/png;base64,' + Buffer.from(bytes).toString('base64')]));
  });
  await page.exposeFunction('dismissScenes', () => page.close());
  await page.evaluate(async list => {
    const select = document.querySelector('select');
    const status = document.querySelector('output');
    const details = document.querySelector('p');
    const img = document.querySelector('img');
    const buttons = [...document.querySelectorAll('button')];
    let version = 0;
    async function update() {
      const current = ++version;
      const scene = list[select.selectedIndex];
      buttons.forEach(b => b.disabled = true);
      img.hidden = true;
      details.textContent = '';
      status.textContent = scene ? 'Loading…' : 'No successful captures yet';
      if (!scene) return;
      const data = await window.loadScene(select.selectedIndex).catch(() => null);
      if (current !== version) return;
      if (!data) { status.textContent = 'Scene changed or damaged. Reopen review.'; return; }
      const { result, conditions: c, baseline } = scene;
      status.textContent = result.ok ? 'Identical' : ({
        'missing-baseline':'No approved baseline', size:'Different image dimensions',
        'comparison-error':'Comparison failed', 'comparison-unavailable':'Comparison unavailable'
      }[result.reason] || result.changed + ' changed pixels');
      details.textContent = [c.project, c.browser, c.width+'×'+c.height+' @'+c.dpr, c.language, c.theme,
        c.motion+' motion', c.touch?'touch':'mouse', c.mode, c.field === 'none' ? null : c.field, c.renderer, c.fixture,
        ...Object.keys(c.flags || {}).filter(k => c.flags[k]),
        'Latest '+scene.revision.slice(0,10), baseline?.revision && 'Baseline '+baseline.revision.slice(0,10)]
        .filter(Boolean).join(' · ');
      for (const b of buttons) {
        const name = b.dataset.testid;
        b.disabled = !data[name];
        b.onclick = () => {
          buttons.forEach(other => other.setAttribute('aria-pressed',String(other === b)));
          img.alt = b.textContent + ' · ' + scene.description;
          img.src = data[name];
          img.hidden = false;
        };
      }
      buttons[0].click();
    }
    for (const scene of list) select.add(new Option([scene.screenshot, scene.conditions.scenario,
      scene.key.slice(0,8)].join(' · ')));
    select.onchange = update;
    addEventListener('keydown', e => { if (e.key === 'Escape') window.dismissScenes(); });
    await update();
  }, rows);
}

export async function latest(args, exportPath) {
  const directory = args[0] === '--export' && args.length === 3 ? exportPath(args[2]) : null;
  const db = openScenes(undefined, args[0] !== '--approve');
  if (!db && (!args.length || (args.length === 1 && args[0] === '--review'))) {
    console.log(JSON.stringify({ rows: [], retired: [], message: 'No successful captures yet' }));
    return;
  }
  if (!db) throw Error('No successful captures yet');
  try {
    const rows = listScenes(db);
    if (!args.length) {
      const retired = retiredScenes(rows);
      console.log(JSON.stringify({ rows, retired }));
    } else if (args[0] === '--approve' && args.length === 4) {
      approve(db, ...args.slice(1));
    } else if (args[0] === '--export' && args.length === 3) {
      const scene = rows.find(row => row.key === args[1]);
      if (!scene) throw Error('Unknown scene');
      const data = images(db, scene);
      await save(directory, data.baseline, data.latest, data.diff);
    } else if (args[0] === '--review' && args.length === 1) {
      const browser = await chromium.launch({ executablePath: puppeteer.executablePath(), headless: false });
      try {
        const page = await browser.newPage({ offline:true, viewport:null });
        const closed = new Promise(resolve => page.once('close',resolve));
        await showScenes(page,db,rows);
        await closed;
      } finally { await browser.close(); }
    } else throw Error('latest [--review | --export KEY NEW_DIR | --approve KEY RUN SHA256]');
  } finally { db.close(); }
}
