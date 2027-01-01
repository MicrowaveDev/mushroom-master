import { sample } from './qa-sample.js';
import { openScenes, publish } from '../../app/scripts/lib/scenes.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';

test('worker diagnostics share the runner capture directory', async ({}, info) => {
  const run = process.env.MUSHROOM_CAPTURE_RUN;
  expect(run).toMatch(/^[a-f0-9]{32}$/);
  expect(info.project.outputDir).toBe(path.join(repoRoot, '.agent/cache/runs', run, 'raw/results'));
  const diagnostic = info.outputPath('worker.json');
  fs.writeFileSync(diagnostic, JSON.stringify({ run }), { flag: 'wx' });
  expect(fs.realpathSync(diagnostic)).toBe(diagnostic);
});

test('offline reviewer supports touch, keyboard, mouse and Escape', async ({browser}, info) => {
  test.skip(!fs.existsSync(path.resolve(repoRoot, '../app-master/compare.js')), 'Requires the hub sibling');
  const { approve } = await import('../../app/scripts/lib/scenes.js');
  const { showScenes } = await import('../../app/scripts/lib/scene-review.js');
  const { showPair } = await import('../../app/scripts/lib/scene-pair.js');
  const root = info.outputPath('synthetic');
  fs.mkdirSync(path.join(root,'.agent/cache'),{recursive:true});
  const db = openScenes(root);
  try {
    const [meta,png] = sample(1);
    publish(db,meta,png);
    approve(db,meta.key,meta.run,meta.sha);
    publish(db,...sample(2,1));
    publish(db,...sample(3,0,'road.png'));
    for (const width of [320,1280]) {
      const page = await browser.newPage({offline:true,hasTouch:true,viewport:{width,height:720}});
      await showScenes(page,db);
      const id = name => page.getByTestId(name);
      await id('baseline').click();
      assert.match(await id('image').getAttribute('alt'),/^Baseline/);
      await id('diff').tap();
      assert.match(await id('image').getAttribute('alt'),/^Diff/);
      await id('latest').press('Enter');
      assert.match(await id('image').getAttribute('alt'),/^Latest/);
      await id('scene').selectOption({index:1});
      await page.getByText('No approved baseline').waitFor({timeout:3000});
      assert.ok(await id('baseline').isDisabled());
      assert.ok(await id('diff').isDisabled());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('button,select')].every(el => {
          const r = el.getBoundingClientRect();
          return r.height >= 44 && r.bottom < innerHeight && document.elementFromPoint(r.x+r.width/2,r.y+20) === el;
        })));
      await page.screenshot();
      await Promise.all([page.waitForEvent('close'),page.keyboard.down('Escape')]);
    }
    const pair = await browser.newPage({offline:true});
    await showPair(pair,png,png,{ok:true,width:2,height:2});
    assert.equal(await pair.locator('img').count(),2);
    await Promise.all([pair.waitForEvent('close'),pair.keyboard.down('Escape')]);
  } finally {
    db.close();
    fs.rmSync(root,{recursive:true});
  }
});
