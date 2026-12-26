import { chromium } from 'playwright'
import { rolldown } from 'rolldown'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { grid, isPlotCell } from '../../../app/shared/home-base/index.js'
import { layouts, home, mat, bench } from './layouts.js'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
mkdirSync('raw/frames', { recursive:true })
await import('./routes.mjs')
const json = file => JSON.parse(readFileSync(file))
const old = json('../base-8a/frames.json')['b-1280-world-first']
assert.deepEqual(old.rows, Array.from({length:grid.rows}, (_,r) =>
  Array.from({length:grid.cols}, (_,c) => isPlotCell(c,r) ? '#' : '.').join('')))
const report = {assets:{}, frames:{}}
const inputs = {}
function add(file, hash) {
  const body = readFileSync(file)
  const id = file.split('/').pop()
  assert.equal(createHash('sha256').update(body).digest('hex'), hash, file)
  inputs['/__estate__/'+id] = body
  report.assets[id] = hash
}
for (const line of readFileSync('../base-8a/trees.sha256','utf8').trim().split('\n')) {
  const [hash,file] = line.split(/\s+/)
  add(file,hash)
}
const root = '../../home-field-workspace/candidates/'
const batch = json('../art-p/raw/batch.json')
for(const {objectId:id} of layouts.a.slice(0,3)) add(root+'home-base/latest/'+id+'.png',batch[id].sha256)
add(root+'art-q-v1/latest/C.png',json('../art-q2/metrics.json').sources.C.sha256)
assert.equal(Object.keys(inputs).length,10)

const build = await rolldown({input:'scene.js',external:['phaser'],transform:{
  define:{'import.meta.env':JSON.stringify({MODE:'home-field-test',DEV:false})}
}})
const {output} = await build.generate({format:'iife',codeSplitting:false,globals:{phaser:'Phaser'}})
await build.close()
const browser = await chromium.launch({args:['--disable-webgl']})
report.chromium = browser.version()
const failures = []
try {
  for (const [width,height] of [[348,620],[390,844]]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
    page.on('pageerror', e => { failures.push(e.message); console.error(e) })
    const seen = new Set()
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const path = url.pathname
      if (url.origin==='http://127.0.0.1:23911' && route.request().method()==='GET') {
        if(path==='/') return route.fulfill({path:'scene.html'})
        if(path==='/phaser.js') return route.fulfill({path:'../../../node_modules/phaser/dist/phaser.min.js'})
        if(path==='/study.js') return route.fulfill({body:output[0].code,contentType:'text/javascript'})
        if(inputs[path]) {
          seen.add(path)
          return route.fulfill({body:inputs[path],contentType:'image/png'})
        }
        if(/^\/home-field\/(terrain|props|exits)\/[\w-]+\.png$/.test(path)) {
          return route.fulfill({path:'../../../web/public'+path})
        }
      }
      failures.push(url.href)
      return route.abort()
    })
    await page.goto('http://127.0.0.1:23911/')
    await page.evaluate(()=>window.ready)
    assert.equal(seen.size,10)
    for (const key of ['a','b']) for (const mode of ['start','empty','yard','grid','moss','door','back','edge']) {
      const file = [key,width,mode].join('-')
      const details = report.frames[file] = await page.evaluate(([k,m])=>window.draw(k,m),[key,mode])
      await page.screenshot({path:'raw/frames/'+file+'.png'})
      assert.equal(details.font,width===348?'20px':'16px')
      if (mode==='start') assert.equal(details.gates.length,2)
      if (['grid','yard','edge'].includes(mode)) assert.equal(details.gates.length,0)
      if (mode==='start') for (const g of details.gates) assert.ok(g.x>0 && g.right<width && g.y>55 && g.bottom<height-141)
      if(mode==='grid') assert.equal(Object.keys(details.boxes).length,layouts[key].length)
      for (const [id,b] of Object.entries(details.boxes)) {
        const size = grid.w*details.zoom*(id===home.objectId?2:1)
        assert.ok(b.width>=44 && Math.abs(b.width-size)<1 && Math.abs(b.height-size)<1)
        assert.ok(b.left>6 && b.right<width-6 && b.top>60 && b.bottom<height-122, file+' '+id)
      }
      if (['yard','door','back'].includes(mode)) {
        const {counts,samples} = details.probe = await page.evaluate(()=>window.probe())
        console.log(file, counts.overlap, 'overlap,', counts.hit, 'house targets')
        assert.ok(counts.player && counts.house && counts.hit && !counts.intercepted)
        assert.equal(Boolean(counts.overlap),mode==='door')
        assert.equal(counts.hit+counts.overlap,counts.house)
        if(mode==='yard') {
          assert.equal(Boolean(counts.lampOnCup),key==='b')
          assert.equal(Boolean(samples.tableEdge),key==='b')
        }
        details.taps = {}
        for(const [type,pt] of Object.entries(samples)) {
          if(type==='tableEdge' && mode!=='yard') continue
          const before = await page.evaluate(()=>window.testState())
          await page.touchscreen.tap(pt.x,pt.y)
          const state = await page.evaluate(()=>window.testState())
          assert.equal(state.hits,before.hits+Number(type!=='covered'),file+' '+type)
          details.taps[type] = state.hits-before.hits
          await page.evaluate(([k,m])=>window.draw(k,m),[key,mode])
        }
      }
      if(mode==='start' || mode==='yard') {
        details.walkTaps = {}
        const targets = mode==='start'
          ? await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.field-gate')].map(e=>{
              const box = e.getBoundingClientRect()
              return [e.dataset.gate,{x:box.x+box.width/2,y:box.y+box.height/2}]
            })))
          : { [bench]:details.centers[bench], [mat]:details.centers[mat] }
        for(const [id,p] of Object.entries(targets)) {
          await page.evaluate(([k,m])=>window.draw(k,m),[key,mode])
          const before = await page.evaluate(()=>window.testState())
          await page.touchscreen.tap(p.x,p.y)
          const state = await page.evaluate(()=>window.testState())
          assert.equal(before.hits,state.hits)
          const {x,y} = state.foot
          const entries = state.entries.slice(before.entries.length)
          assert.deepEqual(entries,mode==='start'?[id]:[])
          if(id===mat) assert.ok(Math.hypot(x-1976,y-1336)<4)
          if(id===bench) assert.ok(y>1264+28 && y<1490)
          details.walkTaps[id] = {point:p,x,y,entries}
        }
      }
    }
    await page.close()
  }
  assert.deepEqual(failures,[])
  writeFileSync('raw/measurements.json',JSON.stringify(report,null,2))
} finally { await browser.close() }
