import { rolldown } from 'rolldown'
import { readFileSync, writeFileSync } from 'node:fs'
import { bufferSha256, decodePngBuffer } from '@microwavedev/backpack-game-core/tooling/image'
import { alphaBounds } from '@microwavedev/backpack-game-core/tooling/image-analysis'
import { grid, isPlotCell } from '../../../app/shared/home-base/index.js'
import { ids, mat, layouts } from './layouts.js'
import assert from 'node:assert/strict'

export const json = file=>JSON.parse(readFileSync(file))
export const save = (file,data)=>writeFileSync(file,JSON.stringify(data,null,2)+'\n')
export const screens = [[348,620],[390,844],[1440,900]]
const site='http://127.0.0.1:23914'
const root='../../home-field-workspace/candidates/'
const source='../../../web/src/home-field/'
export async function fixture(browser, report) {
  const inputs={}, bounds={}
  function add(file,sha256,measure=false) {
    const body=readFileSync(file)
    const name=file.split('/').pop()
    assert.equal(bufferSha256(body),sha256,file)
    inputs['/__estate__/'+name]=body
    report.assets[name]=sha256
    if (measure) {
      const {x,y,width,height}=alphaBounds(decodePngBuffer(body),{threshold:16})
      bounds[name.slice(0,-4)]={x,y,width,height}
    }
  }
  const old=json('../base-8a/frames.json')['b-1280-world-first']
  assert.deepEqual(old.rows,Array.from({length:grid.rows},(_,r)=>
    Array.from({length:grid.cols},(_,c)=>isPlotCell(c,r)?'#':'.').join('')))
  for(const line of readFileSync('../base-8a/trees.sha256','utf8').trim().split('\n')) {
    const [sha,file]=line.split(/\s+/)
    add(file,sha)
  }
  const base=json('../art-p/raw/batch.json')
  for(const {objectId:id} of layouts.b.slice(0,3)) add(root+'home-base/latest/'+id+'.png',base[id].sha256)
  add(root+'art-q-v1/latest/C.png',json('../art-q2/metrics.json').sources.C.sha256)
  const metrics=json('prep/metrics.json')
  for(const id of ids) {
    add(root+'art-p2/latest/'+id+'.png',metrics[id].sha256,true)
    assert.deepEqual(bounds[id],metrics[id].bounds)
  }
  const moss=root+'base-12/latest/'+mat+'.png'
  const expected=process.env.MOSS_SHA256 ?? '1e32b9c902ca1343b53bf1f7a89f289bdb2c754575e46368a29d77e6777be71d'
  assert.match(expected,/^[a-f0-9]{64}$/)
  add(moss,expected,true)
  report.cover='BASE-12'
  report.bounds=bounds
  const bundle=await rolldown({input:'scene.js',external:['phaser'],transform:{
    define:{'import.meta.env':JSON.stringify({MODE:'home-field-test',DEV:false})}
  }})
  const {output}=await bundle.generate({format:'iife',codeSplitting:false,globals:{phaser:'Phaser'}})
  await bundle.close()
  report.bundleSha256=bufferSha256(Buffer.from(output[0].code))
  return async ([width,height])=>{
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
    const seen=new Set()
    const failures=[]
    page.on('pageerror',e=>{failures.push(e.message);console.error(e.message)})
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()), path=url.pathname
      if(url.origin===site && route.request().method()==='GET') {
        if(path==='/') return route.fulfill({path:'scene.html'})
        if(path==='/phaser.js') return route.fulfill({path:'../../../node_modules/phaser/dist/phaser.min.js'})
        if(path==='/study.js') return route.fulfill({body:output[0].code,contentType:'text/javascript'})
        if(inputs[path]) {
          seen.add(path)
          return route.fulfill({body:inputs[path],contentType:'image/png'})
        }
        if(/^\/(home-field\/(terrain|props|exits)\/[\w-]+|artifacts\/opening_bell_spore)\.png$/.test(path))
          return route.fulfill({path:'../../../web/public'+path})
        if(/^\/(woodland-type|woodland-surfaces|field-hud|base\/editor)\.css$|^\/fonts\/[\w-]+\.woff2$/.test(path))
          return route.fulfill({path:source+path})
      }
      failures.push(url.href)
      return route.abort()
    })
    await page.addInitScript(b=>{ window.bounds=b },bounds)
    await page.goto(site)
    await page.evaluate(()=>window.ready)
    assert.deepEqual([...seen].sort(),Object.keys(inputs).sort())
    return {page, async close(){ await page.close(); assert.deepEqual(failures,[]) }}
  }
}
