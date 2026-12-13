#!/bin/bash
set -eu
d=.agent/tasks/home-field-h3-icons
shasum -a 256 -c "$d/raw/before.sha256" >/dev/null
node --input-type=module - "$d" "${1:-verify}" <<'NODE'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer'
import {chromium} from '@playwright/test'
import {captureScreenshot,assertImagesLoaded} from './tests/game/screenshot-capture.js'
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle')
const [dir,mode]=process.argv.slice(2)
const src='.agent/artifact-image-workspace/raw/h3-icons/',dest='web/src/home-field/woodland/'
const names=JSON.parse(read(dir+'/prompts.json')).map(x=>x.name)
function bounds({width:w,height:h,data},threshold){
 let l=w,t=h,r=0,b=0,count=0,partial=0
 for(let i=0;i<w*h;i++){
  const a=data[4*i+3]
  if(a>0&&a<255)partial++
  if(a<threshold)continue
  count++
  l=Math.min(l,i%w);r=Math.max(r,i%w);t=Math.min(t,i/w|0);b=Math.max(b,i/w|0)
 }
 return {margins:[l,t,w-r-1,h-b-1],coverage:+(count/(w*h)).toFixed(4),partial}
}
function check(p){
 const m=bounds(p,1),v=bounds(p,128)
 assert(Math.min(...m.margins)>=6,'edge')
 assert(v.coverage>=.28&&m.partial>100)
 assert.equal(p.width,150);assert.equal(p.height,150)
 return {edge:m.margins,coverage:v.coverage,partial:m.partial}
}
for(const n of names){
 const file=dest+n+'.png',raw=PNG.sync.read(read(src+n+'.png'))
 const [x,y,r,b]=bounds(raw,32).margins
 assert(Math.min(x,y,r,b)>8)
 const w=raw.width-x-r,h=raw.height-y-b,s=132/Math.max(w,h)
 const out=new PNG({width:150,height:150})
 // Area average in premultiplied alpha. Drop near-invisible export noise.
 const bins=new Float64Array(150*150*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=((j+y)*raw.width+i+x)*4,a=raw.data[k+3]
  if(a<8)continue
  const X=(i-w/2)*s+75,Y=(j-h/2)*s+75
  for(let u=Math.floor(X);u<X+s;u++)for(let v=Math.floor(Y);v<Y+s;v++){
   const m=(v*150+u)*4,z=a*(Math.min(X+s,u+1)-Math.max(X,u))*(Math.min(Y+s,v+1)-Math.max(Y,v))
   bins[m+3]+=z
   for(let c=0;c<3;c++)bins[m+c]+=z*raw.data[k+c]
  }
 }
 for(let i=0;i<bins.length;i+=4){
  const a=bins[i+3]
  if(a<3)continue
  out.data[i+3]=Math.round(a)
  for(let c=0;c<3;c++)out.data[i+c]=Math.round(bins[i+c]/a)
 }
 check(out)
 if(mode==='export')write(file,PNG.sync.write(out,{deflateLevel:9}),{flag:'wx'})
 const p=PNG.sync.read(read(file))
 assert(p.data.equals(out.data))
 console.log(n,read(file).length,JSON.stringify(check(p)))
 p.data[3]=255;assert.throws(()=>check(p),/edge/)
}
console.log('PASS · source pixels, alpha and edge negative control')
if(mode==='verify')process.exit()
const output=mode==='export'?dir+'/raw':mode
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({executablePath:puppeteer.executablePath()})
try{
 const art=n=>'web/public/artifacts/'+n+'.png'
 const refs=[art('ferment_phial'),art('flash_cap'),art('opening_bell_spore'),art('settling_guard'),'web/public/season-ranks/gold.png']
 const icons=names.map(n=>dest+n+'.png')
 const draft=names.map(n=>n==='friends'?'web/public/home-field/props/mushroom_cluster_small_amber.png':dest+n+'.svg')
 for(const [width,height] of [[375,667],[390,844],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<400})
  const row=(label,files,size,light=false)=>'<h2>'+label+'</h2><div style="background:'+(light?'#fff0cf':'#0a271fe0')+'">'+files.map((f,i)=>'<img alt="'+f+'" width="'+(Array.isArray(size)?size[i]:size)+'" src="data:image/'+(f.endsWith('svg')?'svg+xml':'png')+';base64,'+read(f).toString('base64')+'">').join('')+'</div>'
  await page.setContent('<style>body{margin:12px;background:linear-gradient(130deg,#667852,#173a32 62%,#597452);color:#fff3d2;font:14px system-ui}main{max-width:780px;margin:auto}h2{font:600 14px/29px system-ui;margin:0}div{display:flex;align-items:center;justify-content:space-evenly;border-radius:12px;height:60px;backdrop-filter:blur(10px)}img{aspect-ratio:1;object-fit:contain}</style><main>'+
    row('H3a · 48 px',draft,48)+row('H3-icons · 48 px',icons,48)+row('Artifacts + gold · 48 px',refs,48)+row('H3-icons · 44 px',icons,44)+row('22 / 24 / 26 px',Array(3).fill(icons.slice(3)).flat(),[22,22,24,24,26,26])+row('Alpha · 48 px',icons,48)+'</main>')
  await page.locator('div').last().evaluate(el=>el.style.background='#fff0cf')
  await assertImagesLoaded(page)
  assert(await page.evaluate(()=>[...document.images].every(im=>{const b=im.getBoundingClientRect();return b.width===+im.getAttribute('width')&&b.height===b.width&&b.right<=innerWidth&&b.bottom<=innerHeight&&(!im.previousElementSibling||im.previousElementSibling.getBoundingClientRect().right<=b.left)})))
  await captureScreenshot(page,output,width+'.png',{description:'Static Chromium 1x. Journal, friends, library, settings, classic. References: ferment_phial, flash_cap, opening_bell_spore, settling_guard, gold. Small pairs: settings + classic.'})
  await page.close()
 }
}finally{await browser.close()}
NODE
