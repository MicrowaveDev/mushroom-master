import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fileSha256 } from '@microwavedev/backpack-game-core/tooling/image'
import assert from 'node:assert/strict'
import { fixture, save, screens } from './fixture.mjs'
import { ids } from './layouts.js'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('raw/frames',{recursive:true})
await import('./routes.mjs')

const browser=await chromium.launch({args:['--disable-webgl']})
const report={startedAt:new Date(),chromium:browser.version(),assets:{},frames:{},textures:{}}
try {
  const create=await fixture(browser,report)
  for(const size of screens) {
    const [width,height]=size
    const {page,close}=await create(size)
    const actual=await page.evaluate(async keys=>{
      const textures=document.querySelector('#mount').fieldGame.scene.scenes[0].textures
      const result={}
      for(const name of keys) {
        const image=textures.get(name.slice(0,-4)).getSourceImage()
        // Phaser revokes image blob URLs after decoding. Compare decoded RGBA
        // against a fresh decode of the exact bytes intercepted by the fixture.
        const check=new Image()
        check.src='/__estate__/'+name
        await check.decode()
        const hash=async img=>{
          const canvas=document.createElement('canvas')
          canvas.width=img.width
          canvas.height=img.height
          const ctx=canvas.getContext('2d')
          ctx.drawImage(img,0,0)
          const data=ctx.getImageData(0,0,img.width,img.height).data
          const digest=await crypto.subtle.digest('SHA-256',data)
          return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
        }
        result[name]=[await hash(image),await hash(check)]
      }
      return result
    },Object.keys(report.assets).filter(k=>k!=='C.png'))
    for(const [name,[loaded,expected]] of Object.entries(actual)) assert.equal(loaded,expected,name)
    report.textures[width]=actual
    for(const key of ['b','c']) for(const mode of ['start','empty','yard','tray','native','bare','door','back','moss','repeat','fit']) {
      if(key==='b' && ['empty','repeat','fit','native','bare'].includes(mode)) continue
      const file=[key,width,mode].join('-')
      const draw=()=>page.evaluate(([k,m])=>window.draw(k,m),[key,mode])
      const row=report.frames[file]=await draw()
      const path='raw/frames/'+file+'.png'
      await page.screenshot({path})
      row.sha256=fileSha256(path)
      assert.deepEqual(row.buffer,size)
      assert.equal(row.font,width===348?'20px':'16px')
      assert.equal(row.reduced,true)
      if(mode==='start') {
        assert.equal(row.gates.length,2)
        row.taps={}
        for(const g of row.gates) {
          const before=await page.evaluate(()=>window.testState())
          await page.touchscreen.tap(g.x+g.width/2,g.y+g.height/2)
          const after=await page.evaluate(()=>window.testState())
          row.taps[g.id]=after.entries.slice(before.entries.length)
          assert.deepEqual(row.taps[g.id],[g.id])
          await draw()
        }
      }
      if(mode==='tray' || mode==='native') {
        assert.equal(row.buttons.length,4)
        for(const b of row.buttons) assert.ok(b.width>=44 && b.height>=44 && b.right<width && b.bottom<height && !b.overflow,file)
        for(const p of row.projected) assert.ok(p.x-p.w/2>=0 && p.x+p.w/2<=width,file+' '+p.id)
      }
      if(['yard','door','back','repeat','fit'].includes(mode)) {
        const {counts:c,samples}=row.probe=await page.evaluate(()=>window.probe())
        console.log(file,JSON.stringify(c))
        if(mode==='repeat'||mode==='fit') {
          if(mode==='fit') assert.equal(c.hedgeOverlap,0)
          assert.equal(c.hedges.length,6)
          assert.ok(c.hedges.every(n=>n>0))
          continue
        }
        assert.ok(c.hero && c.house && c.hit && !c.intercepted)
        assert.equal(c.hit+c.onDoor,c.house)
        assert.equal(c.onDoor>0,mode==='door')
        if(mode==='yard') {
          for(const id of ids) {
            const p=row.projected.find(o=>o.id===id)
            assert.ok(p.w>=47.99 && (width>390 || p.w<=56))
            assert.ok(p.x-p.w/2>=0 && p.x+p.w/2<=width && p.y-p.h>=0 && p.y<=height,file+' '+id)
          }
          assert.ok(c.cup>0 && c.table>0 && samples.stump)
          if(key==='c') assert.equal(c.lampOnCup+c.houseOnTable+c.tableHits,0)
        }
        row.taps={}
        for(const [type,pt] of Object.entries(samples)) {
          if(mode!=='yard' && (type==='stump'||type==='edge')) continue
          const before=await page.evaluate(()=>window.testState())
          await page.touchscreen.tap(pt.x,pt.y)
          const state=await page.evaluate(()=>window.testState())
          row.taps[type]=state.hits-before.hits
          assert.equal(row.taps[type],Number(['visible','edge'].includes(type)),file+' '+type)
          await draw()
        }
      }
    }
    await close()
  }
  save('raw/measurements.json',report)
  console.log(Object.keys(report.frames).length,'frames',report.cover)
} finally { await browser.close() }
