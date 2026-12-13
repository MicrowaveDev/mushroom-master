import { chromium } from '@playwright/test';
import puppeteer from 'puppeteer';
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({executablePath:puppeteer.executablePath()});
try {
 for (const width of [390,1440]) for(const theme of ['minimal','fantasy','cozy']){
  const viewport={width,height:width===390?844:900};
  const page=await browser.newPage({viewport});
  const assets={},errors=[];
  page.on('response',r=>{
   if (!r.ok()) errors.push(r.status());
   if(r.url().includes('/web/')){
    const path=fileURLToPath(r.url());
    assets[path.slice(path.indexOf('/web/')+1)]=createHash('sha256').update(readFileSync(path)).digest('hex');
   }
  });
  page.on('requestfailed',r=>errors.push(r.failure().errorText));
  await page.goto(new URL('index.html#'+theme,import.meta.url).href);
  await page.evaluate(()=>document.fonts.ready);
  const inspect=()=>page.evaluate(()=>{
   const rect=el=>el.getBoundingClientRect().toJSON();
   const elements=[...document.querySelectorAll('button,.hero,.marker,aside,.wallet')];
   const boxes=Object.fromEntries(elements.map(e=>[e.className||e.tagName,rect(e)]));
   const violations=[];
   elements.forEach((e,i)=>{
    const a=rect(e);
    if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight||!a.width||!a.height) violations.push('outside '+e.className);
    if(e.matches('button,.marker')&&(Math.min(a.width,a.height)<44||!e.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))))violations.push('hit '+e.className);
    for(const other of elements.slice(i+1)){
     const b=rect(other);
     if(a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom)violations.push('overlap '+e.className+' '+other.className);
    }
   });
   function luminance(color){
    const [r,g,b]=color.match(/\d+/g).map(Number).map(n=>n<=10?n/3294:(n/255+.055)**2.4/1.055**2.4);
    return .2126*r+.7152*g+.0722*b;
   }
   const contrast=[...document.querySelectorAll('.gate span,aside,.profile,.wallet,.menu,.battle')].map(e=>{
    const s=getComputedStyle(e),a=luminance(s.color)+.05,b=luminance(s.backgroundColor)+.05;
    return {text:e.innerText,fg:s.color,bg:s.backgroundColor,ratio:Math.max(a/b,b/a)};
   });
   return {boxes,contrast,violations,brokenImages:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.alt),
    overflowX:document.documentElement.scrollWidth>innerWidth,document:{scrollY,scrollHeight:document.documentElement.scrollHeight}};
  });
  const result=await inspect();
  const name=theme+'-'+width;
  const save=(ext,data)=>writeFileSync(new URL('raw/'+name+'.'+ext,import.meta.url),data);
  save('png',await page.screenshot());
  await page.addStyleTag({content:'.battle{top:55%!important;left:50%!important;right:auto!important;bottom:auto!important;translate:-50% -50%!important}'});
  const negative=(await inspect()).violations;
  save('json',JSON.stringify({name,viewport,assets,errors,...result,negative},null,2)+'\n');
  console.log(name,result.violations,errors,Math.min(...result.contrast.map(c=>c.ratio)));
  assert.deepEqual([...errors,...result.violations,...result.brokenImages],[]);
  assert(!result.overflowX&&!result.document.scrollY&&result.document.scrollHeight===viewport.height);
  assert(result.contrast.every(c=>c.ratio>=4.5));
  assert.equal(assets['web/src/home-field/dev/thalla-draft.png'],'4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5');
  assert(negative.includes('overlap hero battle'));
  await page.close();
 }
} finally {await browser.close()}
