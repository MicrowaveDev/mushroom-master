import { chromium } from 'playwright'
import { fileSha256 } from '@microwavedev/backpack-game-core/tooling/image'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { fixture, save, json, screens } from './fixture.mjs'
import { mat } from './layouts.js'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const browser=await chromium.launch({args:['--disable-webgl']})
const report={assets:{},frames:{}}
try {
  const create=await fixture(browser,report)
  const measurements=json('raw/measurements.json')
  assert.equal(report.bundleSha256,measurements.bundleSha256)
  assert.deepEqual(report.assets,measurements.assets)
  for(const size of screens) {
    const {page,close}=await create(size)
    for(const key of ['b','c']) {
      const file=key+'-'+size[0]+'-contact'
      await page.evaluate(k=>window.draw(k,'yard'),key)
      const target=await page.evaluate(()=>{
        const s=document.querySelector('#mount').fieldGame.scene.scenes[0]
        return s.view.project({x:1976,y:1378})
      })
      await page.touchscreen.tap(target.x,target.y)
      const {foot}=await page.evaluate(()=>window.testState())
      const result=await page.evaluate(id=>{
        const s=document.querySelector('#mount').fieldGame.scene.scenes[0]
        const cover=s.children.getByName(id)
        const sprite=cover.list[0]
        const {tx,ty,a,d}=sprite.getWorldTransformMatrix()
        const {x,y}=s.walk.foot
        const u=Math.floor((x-tx)/a+sprite.displayOriginX)
        const v=Math.floor((s.view.worldY(y)-ty)/d+sprite.displayOriginY)
        return {u,v,alpha:s.textures.getPixelAlpha(u,v,id,sprite.frame.name),
          heroDepth:s.children.getByName('player').depth,coverDepth:cover.depth}
      },mat)
      const path='raw/frames/'+file+'.png'
      await page.screenshot({path})
      assert.ok(Math.hypot(foot.x-1976,foot.y-1378)<4 && result.alpha>16 && result.heroDepth>result.coverDepth,file+' '+JSON.stringify({result,foot}))
      report.frames[file]={target,foot,...result,sha256:fileSha256(path)}
      console.log(file,foot,result.alpha)
    }
    await close()
  }
  save('raw/contact.json',report)
} finally { await browser.close() }
