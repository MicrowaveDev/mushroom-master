import { evidenceDir } from '../../../tests/game/evidence-path.js';
import fs from 'node:fs';
import {test, expect} from '@playwright/test';
import {createSession,resetDevDb,api} from '../../../tests/game/e2e-helpers.js';
import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
const root='.agent/home-field-workspace/candidates/art-q-v1/latest/';

const metrics=JSON.parse(fs.readFileSync(root+'metrics.json'));
const sources=Object.entries(metrics).map(([id,m])=>[id,m.size,'data:image/png;base64,'+fs.readFileSync(root+id+'.png').toString('base64')]);
for(const [width,height,dpr] of [[390,844,1],[390,844,2],[1440,900,1]]) {
  test.describe(width+'@'+dpr,()=>{
    test.use({viewport:{width,height},deviceScaleFactor:dpr});
    test('Phaser comparison, locked pose and size',async({page,request})=>{
      const out = evidenceDir() + '/';
      await resetDevDb(request);
      const user=await createSession(request,{});
      await api(request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
      await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
      await page.goto('/home?field=1');
      const stage=page.getByTestId('home-field-stage');
      await expect(stage).toHaveAttribute('aria-busy','false',{timeout:20000});
      const report=await stage.evaluate(async(el,items)=>{
        const game=el.fieldGame,scene=game.scene.scenes[0],player=scene.children.getByName('player');
        scene.events.emit('update',2000,2000);
        game.isPaused=true;
        const {x,y,scaleX:scale}=player;
        const poses={};
        for(const [id,n,src] of items){
          const image=new Image();image.src=src;await image.decode();
          const tex=scene.textures.addImage('trial-'+id,image);
          if(id==='house'||id==='lamp'){
            const house=id==='house',z=scene.view.zoom;
            const px=x+(house?-109:103)/z,py=y+(house?-64:32)/z;
            const obj=scene.add.image(px,py,'trial-'+id);
            obj.setOrigin(.5,62/64).setScale((house?98:62)/(.875*n*z)).setDepth(py).setVisible(false);
            poses[id]=obj;
            poses[id+'-shadow']=scene.add.ellipse(px,py-2/z,(house?90:36)/z,(house?14:7)/z,0x243524,.29)
              .setDepth(py-1).setVisible(false);
            if(!house)poses.light=scene.add.image(px,py-15/z,'gold').setDisplaySize(78/z,60/z)
              .setAlpha(.38).setDepth(py-2).setVisible(false);
          }else{
            for(let f=0;f<32;f++)tex.add(f,0,(f%8)*n,Math.floor(f/8)*n,n,n);
          }
        }
        el.renderTrial=(id,f,props)=>{
          const n=items.find(r=>r[0]===id)[1];
          for(const obj of Object.values(poses))obj.setVisible(props);
          player.setTexture(id==='A'?'thalla-draft':'trial-'+id,f).setOrigin(.5,62/64).setScale(scale*64/n);
          const renderer=game.renderer;
          renderer.preRender();game.scene.render(renderer);renderer.postRender();
          return {id,f,x:player.x,y:player.y,origin:player.displayOriginY*player.scaleY,
            height:player.displayHeight*scene.view.zoom,texture:player.texture.key};
        };
        return {canvas:[game.canvas.width,game.canvas.height],dpr:devicePixelRatio,foot:scene.view.project(scene.walk.foot)};
      },sources);
      const key=width+'-'+dpr;
      const poses=[];
      for(const [id] of sources.filter(([,n])=>n<=192)){
        for(const f of [24,27,0,8]){
          const pose=await stage.evaluate((el,[id,f])=>el.renderTrial(id,f,false),[id,f]);
          expect(pose.texture).toBe(id==='A'?'thalla-draft':'trial-'+id);
          poses.push(pose);
          if(f===27)await captureScreenshot(page,out,key+'-'+id+'.png',{description:'Phaser, '+id+' step right #27'});
          const {x,y}=report.foot;
          await page.screenshot({path:out+key+'-'+id+'-'+f+'.png',clip:{x:Math.round(x)-56,y:Math.round(y)-96,width:112,height:110}});
        }
      }
      if(metrics.house&&metrics.lamp) {
        for(const id of ['B128','C']){
          if(!metrics[id])continue;
          await stage.evaluate((el,id)=>el.renderTrial(id,0,true),id);
          await captureScreenshot(page,out,key+'-'+id+'-props.png',{description:'Temporary overlay, house, lamp, facing forward'});
        }
      }
      if(width===390 && dpr===1 && metrics.C && metrics.house && metrics.lamp){
        const {url,log}=await stage.evaluate(async el=>{
          const game=el.fieldGame,scene=game.scene.scenes[0];
          const player=scene.children.getByName('player');
          el.renderTrial('C',0,true);
          const scale=player.scaleX, log=[];
          const lids=scene.children.getByName('blink');
          // Existing lid coordinates are authored against a 64-pixel frame.
          // Measure matching scale here, leaving the application unchanged.
          lids.setScale(scale*2);
          scene.events.on('postupdate',()=>{
            const f=Number(player.frame.name);
            if(player.texture.key!=='trial-C')player.setTexture('trial-C',f);
            player.setOrigin(.5,62/64).setScale(scale);
            lids.setScale(scale*2);
            log.push([Math.round(performance.now()),f,player.x,player.y,lids.visible]);
          });
          const stream=game.canvas.captureStream(30);
          const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3500000});
          const chunks=[];
          rec.ondataavailable=e=>chunks.push(e.data);
          const blob=new Promise(resolve=>{rec.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'}))});
          const wait=t=>new Promise(r=>setTimeout(r,t));
          game.isPaused=false;
          rec.start();
          scene.walk.foot.facing='down';
          await wait(800);
          for(const [x,y,t] of [[1,0,930],[0,-1,1080],[-1,0,1140],[0,1,1080],[1,0,210]]){
            scene.walk.steer(x,y);await wait(t);scene.walk.steer(0,0);await wait(320);
          }
          scene.walk.foot.facing='down';
          await wait(1430);rec.stop();
          const reader=new FileReader();
          const url=await new Promise(r=>{reader.onload=()=>r(reader.result);blob.then(b=>reader.readAsDataURL(b))});
          stream.getTracks().forEach(t=>t.stop());
          return {url,log};
        });
        fs.writeFileSync(out+'walk-C.webm',Buffer.from(url.split(',')[1],'base64'));
        fs.writeFileSync(out+'walk-C.json',JSON.stringify(log));
        expect(log.some(f=>f[1]===27)).toBe(true);
      }
      expect(poses.every(p=>Math.abs(p.origin-poses[0].origin)<.01)).toBe(true);
      fs.writeFileSync(out+key+'.json',JSON.stringify({...report,poses},null,2));
    });
  });
}
