import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const browser = await chromium.launch()
try {
  const page = await browser.newPage({viewport:{width:1600,height:800}})
  const failures = []
  page.on('pageerror', e => failures.push(e.message))
  page.on('requestfailed', r => failures.push(r.url()))
  await page.route(/https?:/, route => {
    failures.push(route.request().url())
    return route.abort()
  })
  const load = name => page.goto(new URL(name,import.meta.url).href)
  const decode = () => page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
  await load('sheet.html')
  await decode()
  await page.screenshot({path:'comparison.png', fullPage:true})
  await load('index.html')
  const seen = new Set()
  for (const width of [348,390,1100]) {
    await page.setViewportSize({width,height:width===348?620:844})
    for (const size of [348,390]) {
      await page.locator('[data-size="'+size+'"]').click()
      for (const pose of ['yard','empty','grid','moss','door','back','start','edge']) {
        await page.locator('select').selectOption(pose)
        await decode()
        const frame = await page.evaluate(()=>({
          fits:document.documentElement.scrollWidth<=innerWidth,
          targets:[...document.querySelectorAll('button,select,nav a')].every(e=>e.getBoundingClientRect().height>=44),
          images:[...document.images].map(i=>[i.getAttribute('src'),i.naturalWidth,i.naturalHeight,i.parentNode.href===i.src])
        }))
        assert.ok(frame.fits && frame.targets)
        assert.deepEqual(frame.images,['a','b'].map(k=>['raw/frames/'+k+'-'+size+'-'+pose+'.png',size,size===348?620:844,true]))
        frame.images.forEach(([file])=>seen.add(file))
      }
    }
    await page.locator('[data-size="348"]').click()
    await page.locator('select').selectOption('yard')
    await decode()
    await page.mouse.move(0,0)
    await page.screenshot({path:'raw/gallery-'+width+'.png',fullPage:true})
  }
  await page.locator('nav a').click()
  await decode()
  assert.equal(await page.locator('img').evaluate(i=>i.naturalWidth),1600)
  assert.deepEqual(failures,[])
  assert.equal(seen.size,32)
  writeFileSync('raw/gallery.json',JSON.stringify({chromium:browser.version(), widths:[348,390,1100],files:[...seen],failures},null,2))
  console.log('Gallery via file:// · 32 PNGs · 3 widths · no external requests')
} finally { await browser.close() }
