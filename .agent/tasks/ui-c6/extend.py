def extend(k,s):
 if k=='c2':
  s=s[:s.index("    await expect(page.locator('.field-frames")]+"""    await page.locator('.catalog-grid article').first().waitFor();
    await capture('shop');
    if(width===348&&large) {
      await page.locator('dialog header button').first().focus()
      await walk(page,folder,id+'-skins',12)
    }
    await page.getByTestId('catalog-frames').tap()
    await expect(page.locator('.catalog .recap-trim.loaded')).toHaveCount(3)
    await capture('frames')
"""+s[s.index("    await page.keyboard.press('Escape');",s.index("await capture('shop')")):]
  s=s.replace("    await snap('open');","""    await snap('open');
    if(width===348&&large)await walk(page,folder,id+'-menu',10)""")
  s=s.replace("    await checkFocus(bell);","    await checkFocus(bell); await page.waitForTimeout(500); await saveFrame(id+'-return.png',{fullPage:false,description:id+' return'});")
 if k=='a3':
  s=s.replace("4826","4626")
  s=s.replace("mkdirSync(dir);","mkdirSync(dir,{recursive:true});").replace("[390,1440].includes(width)","[348,390,1440].includes(width)")
  s=s[:s.index("const backend=await createApp(")]+"const backend=await createApp();\n"+s[s.index('const browser='):]
  s=s[:s.index("          if(art!=='C'){")]+s[s.index("          for(const [outcome,url]"):]
  s=s[:s.index('async function extra(')]+s[s.rindex('try{\n  for(const root'):]
 if k=='focus':
  s=s[:s.index('  async function frames')]+"""
  await tip.waitFor()
  await page.evaluate(()=>{
   document.documentElement.style.fontSize='125%'
   for(const [side,n] of Object.entries({top:24,bottom:12,left:4,right:4}))
    document.documentElement.style.setProperty('--tg-content-safe-area-inset-'+side,n+'px')
  })
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('.tutorial-popup-close').focus()
  await walk(page,folder,lang+'-buy',6)
  await page.mouse.wheel(0,700)
  await page.waitForTimeout(350)
  await captureScreenshot(page,folder,lang+'-scroll.png',{fullPage:false,preserveScroll:true,description:'After wheel to end'})
  await page.locator('[data-tutorial-anchor=shop-affordable-artifact]').first().tap()
  await page.locator('#tutorial-title-place_artifact').waitFor()
  await page.locator('.tutorial-popup-close').focus()
  await walk(page,folder,lang+'-place',6)
  await page.close()
 }
}finally{await browser.close();server.close()}
"""
 return "import {walk} from './focus.mjs';\n"+s
