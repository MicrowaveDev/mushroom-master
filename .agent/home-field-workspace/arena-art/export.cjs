const fs=require('fs'), {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();
 try {
 const page=await browser.newPage();
 const files=['C','thalla-raw','lomie-128','../fix/edited','thalla-fit'].map(name=>'data:image/png;base64,'+fs.readFileSync('sources/'+name+'.png').toString('base64'));
 const results=await page.evaluate(async files=>{
 const images=await Promise.all(files.map(async src=>{let i=new Image;i.src=src;await i.decode();return i}));
 const out={};
 for(const [hero,cells] of Object.entries({
 thalla:[[0,0,384,128,128],[1,0,0,560,618],[4,0,0,888,887],[4,888,0,886,887],[1,560,618,694,636]],
 lomie:[[2,0,0,128,128],[3,0,0,895,887],[2,512,0,128,128],[3,895,0,879,887],[2,640,0,128,128]]
 })){
 let canvas=document.createElement('canvas');canvas.width=640;canvas.height=128;
 let ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
 let info=[];
 for(const [i,[src,x,y,w,h]] of cells.entries()){
 let c=document.createElement('canvas');c.width=w;c.height=h;let g=c.getContext('2d');
 g.drawImage(images[src],-x,-y);
 function bounds(context,w,h,threshold,offset=0){
 let data=context.getImageData(offset,0,w,h).data,l=w,r=0,t=h,b=0;
 for(let j=0;j<w*h;j++)if(data[j*4+3]>=threshold){
 let col=j%w,row=Math.floor(j/w);l=Math.min(l,col);r=Math.max(r,col);t=Math.min(t,row);b=Math.max(b,row)}
 return [l,t,r,b];
 }
 let [l,t,r,b]=bounds(g,w,h,32);
 let scale=[1,.204,1,.148,.129][src];
 let dx=Math.round(64-(l+r+1)*scale/2),dy=124-Math.round((b+1)*scale);
 ctx.save();ctx.beginPath();ctx.rect(128*i,0,128,128);ctx.clip();
 ctx.drawImage(c,i*128+dx,dy,w*scale,h*scale);ctx.restore();
 let pixels=ctx.getImageData(i*128,0,128,128);
 for(let j=0;j<128*128;j++)if(pixels.data[j*4+3]<12||j>=124*128)pixels.data.fill(0,j*4,j*4+4);
 ctx.putImageData(pixels,i*128,0);
 info.push({src,crop:[x,y,w,h],bounds:[l,t,r,b],scale,dx,dy,alpha:bounds(ctx,128,128,1,128*i),solid:bounds(ctx,128,128,128,128*i)});
 }
 out[hero]={info,png:canvas.toDataURL().split(',')[1]};
 }
 return out;
 },files);
 for(let [hero,{info,png}] of Object.entries(results)){
 console.log(hero,JSON.stringify(info));fs.writeFileSync(hero+'.png',Buffer.from(png,'base64'));
 }
 }finally{await browser.close()}
})();
