import fs from 'node:fs';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
const root='.agent/home-field-workspace/candidates/art-q-v1/latest/';
const out='.agent/tasks/art-q/raw/';
const metrics=JSON.parse(fs.readFileSync(root+'metrics.json'));
const png=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64');
const names={A:'A · Пилот',B:'B · Мягкий край',B128:'B · Мягкий край',B192:'B · Мягкий край',C:'C · Прозрачный',D:'D · Прозрачный'};
const ids=Object.keys(names).filter(id=>metrics[id]);
const screens=ids.map(id=>({id,title:names[id],size:metrics[id].size,
  sheet:png(root+id+'.png'),steps:[27,24,0,8].map(i=>png(out+'390-1-'+id+'-'+i+'.png'))}));
const html=`<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Тхалла · Проверка контура</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1260px;padding:24px;background:#102522;color:#f9eed1;font:16px/1.45 system-ui}h1,h2{font: bold 30px Georgia,serif;color:#ffdc95;margin:0 0 8px}h2{font-size:23px;margin-top:24px}p{margin:0 0 14px;color:#c0d3c8}
section{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}article{min-width:0;background:#1a3530;border-radius:12px;overflow:hidden;text-align:center;padding:10px 0}
b,small{display:block;font-size:14px}small{font-size:13px;color:#bfcebe;margin-bottom:8px}button,select{font:inherit;background:#284640;color:inherit;border:1px solid #6b8375;border-radius:10px;padding:8px;margin:0 6px 6px 0}button{cursor:pointer;background:#ffdd96;color:#132520}
img,canvas{display:block;margin:auto;max-width:100%}#real img{width:100%;image-rendering:auto}
#lab{margin-top:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--width)),1fr))}
@media(max-width:900px){section{grid-template-columns:repeat(3,1fr)}}@media(max-width:560px){body{padding:10px}section{grid-template-columns:repeat(2,1fr)}}
</style>
<div id="field"><h1>Тхалла · Сравнение на поляне</h1>
<p>Кадры из Phaser · 390 × 844 · в профиль, шаг № 27, вторая строка — вид спереди. Все фрагменты увеличены одинаково.</p>
<section id="real"></section></div>
<h2>Проверка спрайтов</h2>
<p>Ниже — отдельный просмотр листов на холсте. A и B используют старый рисунок. C и D используют один новый лист с прозрачностью.</p>
<select aria-label="Направление" id="dir"><option value="3">Вправо</option><option value="0">Вперёд</option><option value="1">Назад</option><option value="2">Влево</option></select>
<select aria-label="Фон" id="bg"><option value="#244b35">Тёмная трава</option><option value="#adbc6c">Светлая трава</option><option value="#fff">Белый</option><option value="#000">Чёрный</option></select>
<select aria-label="Размер" id="zoom"><option value="1">100%</option><option value="2">200%</option><option value="4">400%</option></select>
<button id="play">Шагать</button><button id="next">Следующий кадр</button><span id="label"></span>
<section id="lab"></section>
<script>
const list=${JSON.stringify(screens)};
const el=id=>document.getElementById(id);
let f=3,playing=false;
for(const item of list){
  const title='<b>'+item.title+'</b><small>'+item.size+' × '+item.size+'</small>';
  const a=document.createElement('article');a.innerHTML=title+'<img src="'+item.steps[0]+'"><img src="'+item.steps[2]+'">';el('real').append(a);
  const b=document.createElement('article');b.innerHTML=title+'<canvas></canvas>';el('lab').append(b);
  item.c=b.querySelector('canvas');item.im=new Image();item.im.src=item.sheet;
}
function draw(){
 const i=+el('dir').value*8+f,z=+el('zoom').value;
 el('label').textContent='Кадр '+i;
 el('lab').style.setProperty('--width',z*112+'px');
 for(const {size:n,c,im} of list){
   c.width=108*z;c.height=108*z;c.style.background=el('bg').value;
   const g=c.getContext('2d');const w=80/56*64*z;
   g.drawImage(im,(i%8)*n,Math.floor(i/8)*n,n,n,(108*z-w)/2,96*z-w*62/64,w,w);
 }
}
for(const id of ['dir','bg','zoom'])el(id).onchange=draw;
el('next').onclick=()=>{playing=false;el('play').textContent='Шагать';f=(f+1)%8;draw()};
el('play').onclick=()=>{playing=!playing;el('play').textContent=playing?'Пауза':'Шагать'};
setInterval(()=>{if(playing){f=(f<2||f===7)?2:f+1;draw()}},150);
Promise.all(list.map(i=>i.im.decode())).then(()=>{draw();window.ready=true});
</script></html>`;
fs.writeFileSync(out+'compare.html',html);
const browser=await chromium.launch();
try{
const page=await browser.newPage({viewport:{width:1200,height:1000}});
await page.goto(pathToFileURL(out+'compare.html').href);
await page.waitForFunction(()=>window.ready);
await page.evaluate(()=>document.querySelector('h2').style.display='none');
await page.setViewportSize({width:1200,height:Math.ceil(await page.locator('#field').evaluate(e=>e.getBoundingClientRect().bottom+18))});
await captureScreenshot(page,out,'comparison.png',{description:'Phaser crops of frames 27 and 0, same zoom'});
await page.setViewportSize({width:1500,height:1200});
for(const zoom of ['1','2','4'])for(const [idx,bg] of ['#244b35','#adbc6c','#fff','#000'].entries()){
 await page.selectOption('#zoom',zoom);await page.selectOption('#bg',bg);
 await page.locator('#lab').screenshot({path:out+'edges-'+zoom+'-'+idx+'.png'});
}
await page.click('#play');await page.waitForFunction(()=>document.querySelector('#label').textContent!=='Кадр 27');
await page.click('#play');await page.click('#next');
}finally{await browser.close()}
