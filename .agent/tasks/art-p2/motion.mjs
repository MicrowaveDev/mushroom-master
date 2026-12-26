import { chromium } from 'playwright'
import { fileSha256 } from '@microwavedev/backpack-game-core/tooling/image'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { timeline, checkTimeline } from './timeline.mjs'
import { fixture, json, save, screens } from './fixture.mjs'
import { basin, tea, lamp } from './layouts.js'
import { makeClock } from './details.js'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('raw/motion',{recursive:true})
const report={assets:{},simulations:{},clips:{}}
for (const visible of [[],[lamp],[basin,tea,lamp,'firefly']]) {
  const clock=makeClock()
  const events=[]
  const last=new Map()
  for(let time=0;time<=120000;time+=20) {
    const active=clock.update(20,visible)
    const previous=events.at(-1)
    if (!active) {
      if(previous && !previous.end) previous.end=time
      continue
    }
    const {id,progress}=active
    if(progress===0) {
      assert.ok(!previous || previous.end && time-previous.end>=8000)
      if(previous && visible.length===4) assert.ok(time-previous.end<=15000)
      assert.ok(time-(last.get(id)??-Infinity)>=30000)
      last.set(id,time)
      events.push({id,start:time})
    } else assert.equal(previous.id,id)
  }
  for(const e of events) if(e.end) assert.ok(e.end-e.start>=1000 && e.end-e.start<=2000)
  assert.deepEqual(new Set(events.map(e=>e.id)),new Set(visible))
  clock.reset()
  for(let i=0;i<400;i++) assert.ok(!clock.update(20,visible))
  report.simulations[visible.length]=events
}

const browser=await chromium.launch({args:['--disable-webgl','--disable-background-timer-throttling']})
try {
  const create=await fixture(browser,report)
  async function record(size,key) {
    const {page,close}=await create(size)
    const label=key+'-'+size[0]
    await page.evaluate(k=>window.draw(k,'yard'),key)
    const clean=await page.evaluate(()=>{
      const game=document.querySelector('#mount').fieldGame
      function simulate() {
        for(let i=0;i<1200;i++) game.effects.update(100,game.effects.reduced(),i*100,false)
        return [game.effects.reduced(),window.effects.events.length]
      }
      return simulate()
    })
    assert.deepEqual(clean,[true,0])
    await page.evaluate(()=>document.documentElement.classList.add('reduced-motion'))
    await page.emulateMedia({reducedMotion:'no-preference'})
    const app=await page.evaluate(()=>{
      const game=document.querySelector('#mount').fieldGame
      for(let i=0;i<1200;i++) game.effects.update(100,game.effects.reduced(),i*100,false)
      return [game.effects.reduced(),window.effects.events.length]
    })
    assert.deepEqual(app,[true,0])
    await page.evaluate(()=>{
      const chunks=[]
      const stream=document.querySelector('canvas').captureStream(20)
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3600000})
      recorder.ondataavailable=e=>chunks.push(e.data)
      window.capture=new Promise(resolve=>{
        recorder.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop())
          const reader=new FileReader()
          reader.onload=()=>resolve({data:reader.result.split(',')[1],events:window.effects.events,elapsed:performance.now()-start})
          reader.readAsDataURL(new Blob(chunks))
        }
      })
      const start=performance.now()
      recorder.start()
      document.documentElement.classList.remove('reduced-motion')
      setTimeout(()=>recorder.stop(),61000)
    })
    // A repeat may reuse peak PNGs from this exact scene and asset set.
    const reuse=process.argv.includes('--reuse-peaks')
    let peaks={}
    if(reuse) {
      const previous=json('raw/motion.json')
      assert.equal(report.bundleSha256,previous.bundleSha256)
      assert.deepEqual(report.assets,previous.assets)
      peaks=previous.clips[label].peaks
      for(const id of [basin,tea,lamp]) {
        assert.equal(fileSha256('raw/motion/'+label+'-'+id+'.png'),peaks[id].sha256)
      }
    } else for(const id of [basin,tea,lamp]) {
      await page.waitForFunction(id=>window.effects.active?.id===id && window.effects.active.t>.4,id,{timeout:23000})
      const snap='raw/motion/'+label+'-'+id+'.png'
      const active=await page.evaluate(()=>window.effects.active)
      await page.screenshot({path:snap})
      assert.equal(active.id,id)
      peaks[id]={...active,sha256:fileSha256(snap)}
    }
    const {data,events,elapsed}=await page.evaluate(()=>window.capture)
    const path='raw/motion/'+label+'.webm'
    writeFileSync(path,Buffer.from(data,'base64'))
    assert.ok(elapsed>=60000)
    assert.ok(events.length>=4)
    for(let i=1;i<events.length;i++) assert.ok(events[i].start-events[i-1].start>=9000)
    const timing=timeline(path)
    console.log(label,timing)
    report.clips[label]={peaks,reusedPeaks:reuse,elapsed,events,system:clean,app,sha256:fileSha256(path),timing}
    save('raw/motion/'+label+'.json',report.clips[label])
    console.log(label,elapsed,events.map(e=>e.id))
    await close()
  }
  const selected=process.argv.slice(2).filter(s=>s!=='--reuse-peaks')
  for(const entry of selected) assert.ok(/^[bc]-(348|1440)$/.test(entry))
  for(const size of [screens[0],screens[2]]) for(const key of ['b','c']) {
    const label=key+'-'+size[0]
    if(!selected.length || selected.includes(label)) await record(size,key)
    else {
      const previous=json('raw/motion.json')
      assert.equal(report.bundleSha256,previous.bundleSha256)
      assert.deepEqual(report.assets,previous.assets)
      const clip=previous.clips[label]
      const path='raw/motion/'+label+'.webm'
      assert.equal(clip.sha256,fileSha256(path))
      report.clips[label]={...clip,timing:timeline(path)}
    }
  }
  save('raw/motion.json',report)
  for(const clip of Object.values(report.clips)) checkTimeline(clip.timing)
} finally { await browser.close() }
