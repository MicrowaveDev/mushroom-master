const {chromium}=require('playwright'),fs=require('fs');
(async()=>{const b=await chromium.launch(),page=await b.newPage();await page.goto('file://'+__dirname+'/../cs-b/motion.html');await page.click('#pause');
await page.evaluate(async()=>{await field.decode();await sprite.decode();clock=0});
for(let i=2;i<8;i++){
await page.waitForFunction(i=>document.querySelector('output').value==='Кадр '+i,i);
await page.locator('canvas').screenshot({path:__dirname+'/old-'+i+'.png'});
console.log(i,await page.evaluate(()=>[scene.value,document.querySelector('#size').value,mode.value]));
await page.click('#step')}
await b.close()})()
