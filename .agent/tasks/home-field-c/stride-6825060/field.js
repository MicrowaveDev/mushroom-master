import {test,expect} from '@playwright/test';
import {api,createSession,resetDevDb} from './e2e-helpers.js';
import {captureScreenshot} from './screenshot-capture.js';
import {repoRoot} from '../../app/shared/repo-root.js';
import fs from 'node:fs';
const dir=repoRoot+'/.agent/tasks/home-field-c/stride-6825060';
test('[Req 15-B] CS B field-only local comparison',async({page,request})=>{
 await resetDevDb(request);
 const user=await createSession(request,{telegramId:6543,username:'proof',name:'Proof'});
 await api(request,user.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await page.addInitScript(key=>localStorage.setItem('sessionKey',key),user.sessionKey);
 for(const [name,width,height] of [['mobile',390,844],['desktop',1440,900]]){
 await page.setViewportSize({width,height});await page.goto('/home?field=1');
 const stage=page.getByTestId('home-field-stage');await expect(stage).toHaveAttribute('aria-busy','false');
 await page.evaluate(()=>document.fonts.ready);
 const pos=await stage.evaluate(async el=>{
 const s=el.fieldGame.scene.scenes[0],player=s.children.getByName('player');
 for(const item of s.children.list)if([player.depth,player.depth-1,player.depth-2].includes(item.depth))item.setVisible(false);
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
 const xy=s.view.project(player),box=el.querySelector('canvas').getBoundingClientRect();
 return {x:Math.round(box.left+xy.x),y:Math.round(box.top+xy.y)}});
 fs.writeFileSync(dir+'/'+name+'-anchor.json',JSON.stringify(pos));
 await captureScreenshot(page,dir,name+'-field.png',{description:'E1 without stand-in at spawn'});
 }
});
