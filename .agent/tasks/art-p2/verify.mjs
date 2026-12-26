import { chromium } from 'playwright'
import { copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fileSha256 } from '@microwavedev/backpack-game-core/tooling/image'
import { json, save } from './fixture.mjs'
import { tea } from './layouts.js'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const manifest=json('candidate-evidence.manifest.json')
const stump=manifest.candidates.find(c=>c.id===tea)
copyFileSync('../../../'+stump.file,'raw/stump.png')
assert.equal(fileSha256('raw/stump.png'),stump.sha256)
for(const [file,sha] of Object.entries(manifest.proofs)) assert.equal(fileSha256(file),sha,file)
if(process.argv.includes('--verdicts')) {
  const {assets}=json('critique/verdicts.json')
  assert.equal(assets.length,3)
  for(const c of manifest.candidates) {
    const row=assets.find(r=>r.id===c.id)
    assert.equal(row.candidateEvidenceManifestSha256,fileSha256('candidate-evidence.manifest.json'))
    assert.equal(row.candidateRoot,manifest.candidateRoot)
    assert.equal(row.candidatePath,c.file)
    assert.equal(row.rawSourcePath,c.rawSource.file)
    assert.equal(row.narrowScreenshotSha256,manifest.proofs['raw/frames/c-348-tray.png'])
    assert.equal(row.candidateSha256,c.sha256)
    assert.equal(row.rawSourceSha256,c.rawSource.sha256)
    assert.equal(row.mobileScreenshotSha256,manifest.proofs[manifest.mobile])
    assert.equal(row.desktopScreenshotSha256,manifest.proofs[manifest.desktop])
    assert.equal(row.accepted,false)
    assert.ok(['needs_review','needs_regen','rejected'].includes(row.verdict))
    for(const check of ['repeat','connector','cleanPreview','styleCohesion','alpha','scale','sceneFit','familyCohesion'])
      assert.ok(['pass','fail','pending','not_applicable'].includes(row[check+'Check']),c.id+' '+check)
  }
}
const browser=await chromium.launch()
const seen=new Set(), failures=[]
try {
  const page=await browser.newPage()
  page.on('pageerror',e=>failures.push(e.message))
  await page.route(/https?:/,route=>{failures.push(route.request().url());return route.abort()})
  await page.goto(new URL('index.html',import.meta.url).href)
  const poses=await page.locator('#view option').evaluateAll(options=>options.map(o=>o.value))
  const widths=[348,390,1100]
  for(const width of widths) {
    await page.setViewportSize({width,height:width===348?620:844})
    await page.locator('#view').selectOption('yard')
    await page.locator('#size').selectOption('348')
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
    await page.mouse.move(0,0)
    await page.screenshot({path:'raw/gallery-'+width+'.png',fullPage:true})
    for(const mode of poses) {
      await page.locator('#view').selectOption(mode)
      for(const size of [348,390,1440]) {
        if(size===390 && await page.locator('#size option[value="390"]').isDisabled()) continue
        await page.locator('#size').selectOption(String(size))
        const paths=await page.evaluate(async size=>{
          if(document.documentElement.scrollWidth>innerWidth) throw Error('overflow')
          for(const el of document.querySelectorAll('select,a')) if(el.getBoundingClientRect().height<44 && !el.closest('figure')) throw Error('target size')
          const media=[...document.querySelectorAll('main img,video')]
          return Promise.all(media.map(async el=>{
            if(el.tagName==='IMG') {
              await el.decode()
              if(el.parentElement.href!==el.src || el.naturalWidth!==size) throw Error('unexpected image')
            } else {
              await el.play()
              el.pause()
              if(el.videoWidth!==size) throw Error('unexpected video')
            }
            return el.getAttribute('src')
          }))
        },size)
        assert.equal(paths.length,2)
        paths.forEach(p=>seen.add(p))
      }
    }
  }
  assert.deepEqual(failures,[])
  const expected=Object.keys(manifest.proofs).filter(f=>/^raw\/(frames|motion)\//.test(f))
  assert.deepEqual([...seen].sort(),expected.sort())
  for(const file of await page.locator('footer a').evaluateAll(links=>links.map(a=>a.getAttribute('href')))) assert.ok(existsSync(file),file)
  save('raw/gallery.json',{widths,poses,files:[...seen],failures})
  console.log(widths.length,'gallery widths,',seen.size,'media paths, all local')
} finally { await browser.close() }
