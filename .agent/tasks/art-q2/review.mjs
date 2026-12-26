import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const dir=path.join(import.meta.dirname,'raw');
const names=['A','B128','C'];
const matrix=['348-1','390-1','390-2','1440-1'];
const tags=(prefix,suffix='',extension='png')=>names.map(name=>{
  const file=prefix+'-'+name+suffix+'.'+extension;
  return extension==='png'?'<figure><figcaption>'+file+'</figcaption><img src="'+file+'"></figure>':
    '<video muted controls playsinline src="'+file+'"></video>';
}).join('');
const html=`<!doctype html><meta charset="utf-8"><title>ART-Q2</title>
<style>body{font:16px system-ui;background:#191d18;color:white}section{display:flex;gap:6px}figure{margin:0}img{display:block}button{padding:10px}</style>
<h1>ART-Q2 · A / B128 / C</h1>
<p>RU · появление и остановка. EN · поворот с отступами. Кадры Phaser 0–31, внизу моргание. Игровой звук отключён.</p>
<h2>76 и 92 CSS px</h2>
${[76,92].map(h=>'<section>'+names.map(v=>'<img src="'+v+'-'+h+'.png">').join('')+'</section>').join('')}
<h2>C · границы движения и лимит</h2>
<section><img src="edge-480.png"><img src="edge-1312.png"><img src="cap.png"><img src="continue.png"></section>
${matrix.map(m=>`<h2>${m}</h2>${m.startsWith('390')?`<button onclick="for(const v of this.nextElementSibling.children){v.currentTime=0;v.play()}">С начала</button><section>${tags(m,'','webm')}</section>`:''}
${['-spawn','-stop','-turn',''].map(s=>'<section>'+tags(m,s)+'</section>').join('')}`).join('')}`;
const index=path.join(dir,'index.html');
fs.writeFileSync(index,html);
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  await page.route("https://review.invalid/**",r=>r.fulfill({path:path.join(dir,path.basename(r.request().url()))}));
  await page.goto("https://review.invalid/index.html");
  const review=await page.evaluate(async()=>{
    const result=[];
    for(const video of document.querySelectorAll('video')){
      const name=video.getAttribute("src");
      const source=URL.createObjectURL(await (await fetch(name)).blob());
      await new Promise(resolve=>{video.onloadeddata=resolve;video.src=source;});
      if(!video.videoWidth) throw Error(video.src);
      const canvas=document.createElement('canvas');
      canvas.width=8*110;canvas.height=238;
      const ctx=canvas.getContext('2d');
      for(let j=0;j<8;j++){
        await new Promise(resolve=>{video.onseeked=resolve;video.currentTime=(j+1)*video.duration/9;});
        ctx.drawImage(video,0,0,video.videoWidth,video.videoHeight,j*110,0,110,238);
      }
      result.push({name,width:video.videoWidth,height:video.videoHeight,
        duration:video.duration,preview:canvas.toDataURL().split(',')[1]});
    }
    const canvas=document.createElement('canvas');
    canvas.width=360*4;canvas.height=360*3;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    for(const [j,v] of ['A','B128','C'].entries()){
      const img=document.querySelector('[src="390-1-'+v+'.png"]');
      for(const [k,i] of [0,32,24,27].entries()){
        ctx.drawImage(img,i%8*110+10,Math.floor(i/8)*110+10,90,90,k*360,j*360,360,360);
      }
    }
    return {result,detail:canvas.toDataURL().split(',')[1]};
  });
  fs.writeFileSync(path.join(dir,'detail.png'),Buffer.from(review.detail,'base64'));
  for(const entry of review.result){
    fs.writeFileSync(path.join(dir,entry.name+'.png'),Buffer.from(entry.preview,'base64'));
    delete entry.preview;
  }
  fs.writeFileSync(path.join(dir,'videos.json'),JSON.stringify(review.result,null,2));
} finally {await browser.close();}
