const {chromium}=require('playwright'),assert=require('node:assert');
(async()=>{let b=await chromium.launch(),p=await b.newPage();p.on('pageerror',e=>{throw e});await p.goto('file://'+__dirname+'/motion.html');
for(let scene of ['mobile','desktop'])for(let size of ['76','80','92'])for(let mode of ['idle','walk']){
 for(let [key,value] of Object.entries({scene,size,mode}))await p.selectOption('#'+key,value);
 const frames=await p.evaluate(async()=>{await Promise.all([sprite.decode(),field.decode(),...Array.from(document.images,i=>i.decode())]);let seen=new Set();for(let i=0;i<42;i++){await new Promise(r=>setTimeout(r,46));seen.add($('frame').value)}return [...seen]});
 console.log(scene,size,mode,frames);assert.equal(frames.length,mode==='walk'?6:2)}

await p.click('#travel');await p.waitForFunction(()=>travel&&clock>=3600);const state=await p.evaluate(()=>({clock,run,travel}));assert.deepStrictEqual(state,{clock:3600,run:false,travel:true});console.log(state);
await b.close()})().catch(e=>{console.error(e);process.exit(1)})
