const fs=require('fs'),{chromium}=require('playwright'),assert=require('assert/strict'),{pathToFileURL}=require('url');
(async()=>{
 const browser=await chromium.launch();
 try {
 for (const dpr of [1,2]) {
 const page=await browser.newPage({viewport:{width:720,height:570},deviceScaleFactor:dpr});
 await page.route('**/*',route=>{
 const file=new URL(route.request().url()).pathname.slice(1);
 if(!file)return route.fulfill({contentType:'text/html',body:'<body></body>'});
 if(['lomie.png','thalla.png'].includes(file))return route.fulfill({path:file});
 if(file==='web/src/home-field/woodland/arena-cavern.png')return route.fulfill({path:'../../../'+file});
 return route.abort();
 });
 await page.goto('http://arena.test/');
 let html='<style>body{margin:0;display:grid;grid-template-columns:repeat(3,240px)}section{height:114px;display:flex;justify-content:center;align-items:end;background:url(../../../web/src/home-field/woodland/arena-cavern.png) center 80%/cover}div{overflow:hidden}img{display:block}</style>';
 for(let i=0;i<5;i++)for(let h of [76,80,92]){
 html+='<section>';
 for(let [hero,idle] of [['thalla',115],['lomie',113]]){
 const size=h*128/idle;
 html+='<div style="width:'+size+'px;margin-bottom:'+(8-4*size/128)+'px"><img src="'+hero+'.png" style="height:'+size+'px;transform:translateX(-'+i*20+'%)"></div>';
 }
 html+='</section>';
 }
 await page.setContent(html);
 const data=await page.evaluate(async()=> {
 let result={};
 for(let img of document.images){
 await img.decode();
 if(result[img.currentSrc])continue;
 let c=document.createElement('canvas');c.width=640;c.height=128;
 let g=c.getContext('2d');g.drawImage(img,0,0);
 result[img.currentSrc]={size:[img.naturalWidth,img.naturalHeight],frames:[]};
 for(let i=0;i<5;i++){
 let a=g.getImageData(i*128,0,128,128).data,edge=0,base=0,area=0;
 for(let p=0;p<16384;p++)if(a[p*4+3]){
 if(p%128<3||p%128>124||p<384||p>=124*128)edge++;
 if(p>>7===123&&a[p*4+3]>=128)base++;
 area++;
 }
 result[img.currentSrc].frames.push({edge,base,area});
 }
 }
 return result;
 });
 assert.equal(Object.keys(data).length,2);
 for(let v of Object.values(data)){
 assert.deepEqual(v.size,[640,128]);assert.equal(new Set(v.frames.map(f=>f.area)).size,5);
 for(let f of v.frames)assert(f.base>1&&!f.edge);
 }
 console.log(dpr,JSON.stringify(data));
 await page.screenshot({path:'proof-'+dpr+'.png'});
 await page.close();
 }
 }finally{await browser.close()}
})();
