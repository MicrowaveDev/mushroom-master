import { evidenceDir } from '../../../tests/game/evidence-path.js';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb, waitForPrepReady } from '../../../tests/game/e2e-helpers.js';
import { captureScreenshot } from '../../../tests/game/screenshot-capture.js';
import registry from '../art-q/evidence.json' with { type:'json' };

const root = path.resolve(process.env.ART_Q_ROOT || '../../../' + registry.root);
const cases = [[348,620,1],[390,844,1],[390,844,2],[1440,900,1]];
const read = variant => {
  const file = path.join(root,variant+'.png');
  const bytes = fs.readFileSync(file);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  expect(sha256).toBe(registry.assets[variant].sha256);
  return {file, bytes, sha256, cell:registry.assets[variant].cell};
};

async function open(page,request,variant,preference,pilot=false) {
  const {file,bytes,sha256,cell} = read(variant);
  await resetDevDb(request);
  const user = await createSession(request, {});
  await api(request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
  await page.addInitScript(({key,cell,variant,pilot})=>{
    localStorage.setItem('sessionKey',key);
    window.q2={cell,variant,pilot};
    if(innerWidth===348) addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='125%');
  }, {key:user.sessionKey,cell,variant,pilot});
  if(preference==='system') await page.emulateMedia({reducedMotion:'reduce'});
  if(preference==='app') await page.route('**/api/bootstrap',async r=>{
    const response=await r.fetch(), json=await response.json();
    json.data.settings.reducedMotion=true;
    await r.fulfill({response,json});
  });
  let loads=0;
  await page.route('**/home-field/characters/thalla/spritesheet.png*',r=>{
    loads++;
    return r.fulfill({body:bytes,contentType:'image/png'});
  });
  page.on('pageerror', e=>console.error(e.message));
  await page.goto(pilot?'/home':'/home?field=1');
  const stage=page.getByTestId('home-field-stage');
  await expect(stage).toHaveAttribute('aria-busy','false',{timeout:15000});
  expect(loads).toBe(1);
  await page.waitForFunction(()=>window.q2.full);
  const info=await stage.evaluate(el=>{
    const g=el.fieldGame,s=g.scene.scenes[0], t=s.textures.get('thalla-draft');
    const {width,height}=t.source[0];
    const rects=Array.from({length:32},(_,i)=>{
      const f=t.get(i);
      return [f.cutX,f.cutY,f.cutWidth,f.cutHeight];
    });
    const resource=performance.getEntriesByType('resource').find(e=>e.name.includes('spritesheet.png'));
    return {...window.q2,renderer:g.renderer.gl?'WebGL':'Canvas',width,height,rects,
      rootFont:getComputedStyle(document.documentElement).fontSize,dpr:devicePixelRatio,
      buffer:[g.canvas.width,g.canvas.height],pngStart:resource.startTime,pngEnd:resource.responseEnd};
  });
  const pad=pilot?8:0;
  expect(info.rects).toEqual(Array.from({length:32},(_,i)=>[i%8*cell+pad,Math.floor(i/8)*cell,cell-2*pad,cell]));
  expect([info.width,info.height]).toEqual([8*cell,4*cell]);
  return {stage,info:{...info,file,sha256,bytes:bytes.length}};
}

// Keep browser-time frames, including pauses. Read composited Phaser pixels
// in postrender before WebGL clears the drawing buffer. HUD is in page shots/video.
function observe(el) {
  const g=el.fieldGame,s=g.scene.scenes[0], get=n=>s.children.getByName(n);
  const p=get('player'), shadow=get('shadow'), lids=get('blink'), cam=s.cameras.main;
  const strip=document.createElement('canvas');
  strip.width=8*110; strip.height=5*110;
  const ctx=strip.getContext('2d'), seen=new Set(), frames=[];
  const home=cam.scrollX;
  let phase=0;
  const track=()=>{
    if(el.pan) cam.scrollX=home+Math.sin(phase+=0.08)*24/s.view.zoom;
  };
  s.events.on('postupdate',track);
  const sample=()=>{
    const time=performance.now(), i=p.frame.name, f=s.walk.foot;
    const pos=cam.matrix.transformPoint(p.x-cam.scrollX,p.y-cam.scrollY);
    const ref=s.view.project(f);
    const offset=(cam.scrollX-home)*s.view.zoom;
    const k=window.q2.cell/64;
    const scale=p.scaleX*s.view.zoom*k;
    const anchored=p.x===f.x && p.y===s.view.worldY(f.y) && p.depth===p.y &&
      shadow.visible && shadow.x===p.x && shadow.y===p.y && shadow.depth<p.depth &&
      p.displayOriginY===62*k && p.displayOriginX===32*k && p.visible &&
      p.scaleX===p.scaleY && lids.scaleX===p.scaleX*k && lids.scaleY===p.scaleY*k &&
      lids.x===p.x && lids.y===p.y && p.texture.key==='thalla-draft';
    frames.push([time,i,f.x,f.y,pos.x,pos.y,offset,scale*56,lids.visible,anchored,
      Math.hypot(pos.x-ref.x+offset,pos.y-ref.y),f.facing,!!s.walk.target]);
    const slot=lids.visible?32:i;
    if(!seen.has(slot)) {
      seen.add(slot);
      ctx.drawImage(g.canvas,Math.round(pos.x)-55,Math.round(pos.y)-99,110,110,slot%8*110,Math.floor(slot/8)*110,110,110);
    }
  };
  g.events.on('postrender',sample);
  el.trace=frames;
  el.finish=()=>{
    g.events.off('postrender',sample);
    s.events.off('postupdate',track);
    cam.scrollX=home;
    return {frames,slots:[...seen],image:strip.toDataURL().split(',')[1]};
  };
}

for(const [width,height,dpr] of cases) for(const variant of ['A','B128','C']) {
  const name=[width,dpr,variant].join('-');
  test('[Req 15-A/B/G/I] '+name,async({browser,request})=>{
    const viewport={width,height};
    const context=await browser.newContext({baseURL:'http://127.0.0.1:23902',viewport,deviceScaleFactor:dpr,
      hasTouch:width<500,recordVideo:width===390?{dir:evidenceDir(),size:viewport}:undefined});
    const page=await context.newPage(),video=page.video();
    try {
      const {stage,info}=await open(page,request,variant);
      if(page.viewportSize().width===348) expect(info.rootFont).toBe("20px");
      await page.waitForFunction(()=>performance.now()>window.q2.first+1700);
      const shot=suffix=>captureScreenshot(page,evidenceDir(),name+'-'+suffix+'.png',{description:name+' '+suffix});
      await shot('spawn');
      await stage.evaluate(observe);
      const handle=await stage.elementHandle();
      for(const [x,y,idle] of [[1150,760,24],[896,760,16],[896,420,8],[896,760,0]]) {
        await stage.evaluate((el,point)=>el.fieldGame.scene.scenes[0].walk.move(point),{x,y});
        await page.waitForFunction(({el,idle,x,y})=>{
          const a=el.trace.at(-1);
          return a && a[1]===idle+1 && a[2]===x && a[3]===y;
        },{el:handle,idle,x,y},{timeout:12000});
      }
      await shot('stop');
      await stage.evaluate(el=>{el.pan=true; el.fieldGame.scene.scenes[0].walk.move({x:1150,y:760});});
      await page.waitForFunction(el=>el.trace.at(-1)[2]===1150,handle);
      await stage.evaluate(el=>el.fieldGame.scene.scenes[0].walk.move({x:896,y:760}));
      await page.waitForFunction(el=>el.trace.at(-1)[2]===896,handle);
      const {image,...data}=await stage.evaluate(el=>el.finish());
      fs.writeFileSync(path.join(evidenceDir(),name+'.png'),Buffer.from(image,'base64'));
      fs.writeFileSync(path.join(evidenceDir(),name+'.json'),JSON.stringify({info,...data}));
      expect(data.slots.sort((a,b)=>a-b)).toEqual(Array.from({length:33},(_,i)=>i));
      expect(data.frames.filter(a=>!a[9]||a[10]>0.1||['down','up','left','right'][a[1]>>3]!==a[11])).toHaveLength(0);
      expect(Math.max(...data.frames.map(a=>a[6]))).toBeGreaterThan(20);
      expect(Math.min(...data.frames.map(a=>a[6]))).toBeLessThan(-20);
      await page.getByTestId('field-menu').click();
      await page.getByRole('button',{name:'EN',exact:true}).click();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('gate-journey')).toHaveText('Journey · Soon');
      await page.setViewportSize({width:height,height:width});
      await page.addStyleTag({content:':root{--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:10px}'});
      await expect(page.getByTestId('field-action')).toBeInViewport({ratio:1});
      await page.waitForTimeout(300);
      await shot('turn');
    } finally {
      await context.close();
      if(video) fs.renameSync(await video.path(),path.join(evidenceDir(),name+'.webm'));
    }
  });
}

test.describe('mobile',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true});
  for(const variant of ['A','B128','C']) for(const preference of ['system','app']) {
    test('[Req 15-I] still '+variant+' '+preference,async({page,request})=>{
      const {stage,info}=await open(page,request,variant,preference);
      await stage.evaluate(observe);
      await page.waitForTimeout(730);
      await stage.evaluate(el=>el.fieldGame.scene.scenes[0].walk.move({x:1050,y:760}));
      await page.waitForTimeout(730);
      const {frames}=await stage.evaluate(el=>el.finish());
      expect([...new Set(frames.map(f=>f[1]))]).toEqual([8,24]);
      expect(frames.every(a=>a[9]&&!a[8]&&!a[12]&&[896,1050].includes(a[2]))).toBeTruthy();
      fs.writeFileSync(path.join(evidenceDir(),variant+'-'+preference+'.json'),JSON.stringify({info,frames}));
    });
  }
  test('[Req 15-C/F/K] candidate C · Journey, Arena and Back',async({page,request})=>{
    const starts=[];
    page.on('request',r=>{if(r.url().endsWith('/api/game-run/start')) starts.push(r.postDataJSON().mode);});
    const {stage}=await open(page,request,'C');
    const id=name=>page.getByTestId(name);
    await id('gate-journey').tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(starts).toEqual([]);
    await id('field-action').tap();
    await waitForPrepReady(page);
    await page.goBack();
    await expect(stage).toHaveAttribute('aria-busy','false');
    await captureScreenshot(page,evidenceDir(),'continue.png',{description:'C after Arena Back'});
    await id('gate-arena').tap();
    await waitForPrepReady(page);
    expect(starts).toEqual(['solo']);
  });
  for(const variant of ['A','B128','C']) test('[Req 15-A] scale '+variant,async({page,request})=>{
    const {stage}=await open(page,request,variant);
    await page.waitForFunction(()=>performance.now()>window.q2.first+1650);
    for(const y of [710,760]) {
      await stage.evaluate((el,y)=>el.fieldGame.scene.scenes[0].walk.move({x:896,y}),y);
      await page.waitForFunction(({el,y})=>el.fieldGame.scene.scenes[0].walk.foot.y===y,
        {el:await stage.elementHandle(),y},{timeout:5000});
    }
    for(const height of [76,92]) {
      await stage.evaluate((el,height)=>{
        window.q2.height=height;
        const g=el.fieldGame;
        g.scale.refresh();
      },height);
      await page.waitForTimeout(200);
      const actual=await stage.evaluate(el=>{
        const s=el.fieldGame.scene.scenes[0];
        return s.children.getByName('player').displayHeight*s.view.zoom*56/64;
      });
      console.log(variant,height,actual);
      expect(actual).toBeCloseTo(height);
      await captureScreenshot(page,evidenceDir(),variant+'-'+height+'.png',{description:'target '+height+' measured '+actual});
    }
  });
});

// Separate timing pass without video, screenshots, texture readbacks or synthetic pan.
test.describe('mobile timing',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true});
  for(const order of ['ABC','BCA','CAB']) for(const letter of order) {
    const variant=letter==='B'?'B128':letter;
    test('[Req 15-A] '+order+' '+variant,async({page,request})=>{
      const {stage,info}=await open(page,request,variant);
      await page.waitForFunction(()=>performance.now()>window.q2.first+1650);
      const times=await stage.evaluate(el=>new Promise(resolve=>{
        const g=el.fieldGame,s=g.scene.scenes[0], times=[];
        s.walk.move({x:1150,y:760});
        let back=false;
        function record(){
          times.push(performance.now());
          if(s.walk.target) return;
          if(!back) {
            back=true;
            s.walk.move({x:896,y:760});
            return;
          }
          g.events.off('postrender',record);
          resolve(times);
        }
        g.events.on('postrender',record);
      }));
      expect(times.length).toBeGreaterThan(30);
      fs.writeFileSync(path.join(evidenceDir(),order+'-'+variant+'.json'),JSON.stringify({info,times}));
    });
  }
});

test.describe('mobile limits',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true});
  test('[Req 15-D] C at daily limit',async({page,request})=>{
    const starts=[];
    page.on('request',r=>{if(r.url().endsWith('/api/game-run/start')) starts.push(r.method());});
    await page.route('**/api/bootstrap',async r=>{
      const response=await r.fetch(),json=await response.json();
      json.data.battleLimit={used:10,limit:10};
      await r.fulfill({response,json});
    });
    const {stage}=await open(page,request,'C');
    for(const id of ['field-action','gate-arena']) {
      const button=page.getByTestId(id);
      await expect(button).toBeDisabled();
      await expect(button).toHaveAccessibleName('Дневной лимит исчерпан');
    }
    await captureScreenshot(page,evidenceDir(),'cap.png',{description:'C · 10/10'});
    await stage.evaluate(el=>el.fieldGame.events.emit('field-entry',{gate:'arena',requestId:1,heroId:'thalla'}));
    await expect(page.getByRole('dialog')).toContainText('Сегодня нельзя');
    expect(starts).toEqual([]);
  });
  test('[Req 15-A/B] C at both walk limits',async({page,request})=>{
    const {stage}=await open(page,request,'C','system');
    for(const x of [1312,480,1312]) {
      await stage.evaluate((el,x)=>el.fieldGame.scene.scenes[0].walk.move({x,y:760}),x);
      await page.waitForFunction(({el,x})=>el.fieldGame.scene.scenes[0].walk.foot.x===x,
        {el:await stage.elementHandle(),x},{timeout:3000});
      const {foot,unit}=await stage.evaluate(el=>{
        const s=el.fieldGame.scene.scenes[0];
        return {foot:s.view.project(s.walk.foot),unit:s.view.zoom*s.children.getByName('player').scaleX};
      });
      // Frame 16 extends 36px left, frame 24 extends 39px right (alpha >=32).
      expect(foot.x-36*unit).toBeGreaterThan(0);
      expect(foot.x+39*unit).toBeLessThan(390);
      await captureScreenshot(page,evidenceDir(),'edge-'+x+'.png',{description:'C · x='+x});
    }
  });
});

test.describe('mobile limits · flag',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true});
  for(const pilot of [true,false]) test('[Req 15-A] '+(pilot?'A /home':'C /home?field=1'),async({page,request})=>{
    await page.route('**/api/bootstrap',async r=>{
      const response=await r.fetch(),json=await response.json();
      json.data.homeField.enabled=true;
      await r.fulfill({response,json});
    });
    const variant=pilot?'A':'C';
    const {stage,info}=await open(page,request,variant,undefined,pilot);
    await page.waitForFunction(()=>performance.now()>window.q2.first+1650);
    const times=await stage.evaluate(el=>new Promise(resolve=>{
      const g=el.fieldGame,s=g.scene.scenes[0], log=[];
      s.walk.move({x:1150,y:760});
      function tick(){
        log.push(performance.now());
        if(s.walk.target) return;
        g.events.off('postrender',tick);
        resolve(log);
      }
      g.events.on('postrender',tick);
    }));
    expect(times.length).toBeGreaterThan(30);
    fs.writeFileSync(path.join(evidenceDir(),'flag-'+variant+'.json'),JSON.stringify({info,times}));
    await captureScreenshot(page,evidenceDir(),'control-'+variant+'.png',{description:'After walk '+page.url()});
  });
});
