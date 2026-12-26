import fs from 'node:fs';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { chromium } from 'playwright';
import { batch, json, sha, verify } from '../art-0/batch.js';
import { readPngRgba } from '../../../app/scripts/lib/bitmap-image-toolkit.js';

const root = '.agent/tasks/art-p/raw/';
const rows = batch(undefined,json(root+'estate-props.json'));
const hero = json('.agent/tasks/art-q/evidence.json').assets.A;
verify(hero.source,hero.sha256);
const data = file => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const inputs = [rows.mushroom_house,rows.mushroom_lantern,{...rows.mushroom_lantern,height:96},rows.oyster_bench];
const browser = await chromium.launch({executablePath:puppeteer.executablePath()});
try {
  for (const dpr of [1,2]) {
    const page = await browser.newPage({deviceScaleFactor:dpr});
    for (const scale of [1,2,4]) {
      const result = await page.evaluate(async ({scale,images,hero,grass}) => {
        const dpr = devicePixelRatio;
        const canvas = document.createElement('canvas');
        const w = 608*scale, h = 448*scale + 224;
        canvas.width = w*dpr;
        canvas.height = h*dpr;
        canvas.style.cssText = 'width:'+w+'px;height:'+h+'px';
        document.body.replaceChildren(canvas);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr,dpr);
        ctx.imageSmoothingQuality='high';
        async function img(src) {
          const i = new Image();
          i.src = src;
          await i.decode();
          return i;
        }
        ctx.fillStyle = ctx.createPattern(await img(grass),'repeat');
        ctx.fillRect(0,0,w,h);
        const a = await img(hero);
        const sizes = [];
        for (const [j,entry] of images.entries()) {
          const {crop:[x,y,cw,ch],height,maxWidth,src} = entry;
          const i = await img(src);
          const s = Math.min(height/ch,(maxWidth??Infinity)/cw);
          sizes.push([cw*s,ch*s]);
          function draw(cx,base,k) {
            ctx.drawImage(i,cx-(x+cw/2)*s*k,base-(y+ch)*s*k,i.width*s*k,i.height*s*k);
          }
          for (const [n,color] of ['black','white','#244b35','#b1c767'].entries()) {
            ctx.fillStyle=color;
            ctx.fillRect(n*152*scale,j*112*scale,152*scale,112*scale);
            draw((n*152+76)*scale,(j*112+106)*scale,scale);
          }
          const base = h-118+112*Math.floor(j/2);
          for (let k=0;k<scale;k++) {
            const cx = 608*k+152+304*(j%2);
            ctx.drawImage(a,0,0,64,64,cx-43,base-84,86,86);
            for (const sign of [-1,1]) draw(cx+sign*(38+cw*s/2),base,1);
          }
        }
        return {dpr,scale,css:[w,h],buffer:[canvas.width,canvas.height],sizes,png:canvas.toDataURL()};
      },{scale,images:inputs.map(row=>({...row,src:data(row.file)})),hero:data(hero.source),grass:data(rows.grass_base_01.file)});
      const {png,...meta}=result;
      const name=root+'dpr'+dpr+'-'+scale+'x';
      const bytes=Buffer.from(png.split(',')[1],'base64');
      assert.equal(meta.dpr,dpr);
      assert.deepEqual(meta.buffer,meta.css.map(n=>n*dpr));
      fs.writeFileSync(name+'.png',bytes,{flag:'wx'});
      const {width,height}=readPngRgba(name+'.png');
      assert.deepEqual([width,height],meta.buffer);
      fs.writeFileSync(name+'.json',JSON.stringify({...meta,hero:hero.sha256,inputs:inputs.map(x=>x.sha256),
        grass:rows.grass_base_01.sha256,sha256:sha(bytes),browser:browser.version()},null,2)+'\n',{flag:'wx'});
      console.log(name,meta.buffer);
    }
    await page.close();
  }
} finally { await browser.close(); }
