const fs=require('fs'),{chromium}=require('playwright'),dir=__dirname,src=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
(async()=>{let b=await chromium.launch(),page=await b.newPage(),sheet=process.argv[2],id=process.argv[3]||'B',sprite=src(sheet||'docs/reference/home-field/thalla-young-concepts/B.png');
for(let name of ['mobile','desktop']){
 let pos=require(dir+'/'+name+'-anchor.json'),viewport=require(dir+'/'+name+'-field.json').viewport;
 await page.setViewportSize(viewport);
 let out=await page.evaluate(async({sprite,bg,pos,sheet})=>{
 const load=async data=>{let i=new Image;i.src=data;await i.decode();return i},base=await load(bg),im=await load(sprite);
 function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
 let g=canvas(innerWidth,innerHeight),board=canvas(3*208,176),seq=canvas(8*120,4*128),result={};
 const draw=(h,i)=>{
 g.drawImage(base,0,0);let {x,y}=pos;
 g.fillStyle='#28321f77';g.beginPath();g.ellipse(x,y,h*.21,h*.055,0,0,7);g.fill();
 if(!sheet)g.drawImage(im,x-h*.32,y-h,h*im.width/im.height,h);
 else {let s=h/visible;g.drawImage(im,i%8*64,Math.floor(i/8)*64,64,64,x-32*s,y-bottom*s,64*s,64*s)}
 };
 let bottom=0,visible=0;
 if(sheet){let a=canvas(64,64);a.drawImage(im,0,0);let pix=a.getImageData(0,0,64,64).data,t=64;
 for(let i=0;i<4096;i++)if(pix[4*i+3]>16){t=Math.min(t,i>>6);bottom=(i>>6)+1}visible=bottom-t}
 for(let [k,h] of [76,80,92].entries()){
 draw(h,0);result[h]=g.canvas.toDataURL();board.drawImage(g.canvas,pos.x-104,pos.y-124,208,176,k*208,0,208,176);
 if(sheet){for(let i=0;i<32;i++){draw(h,i);seq.drawImage(g.canvas,pos.x-60,pos.y-106,120,128,i%8*120,(i>>3)*128,120,128)}result['sequence-'+h]=seq.canvas.toDataURL()}
 }result.sizes=board.canvas.toDataURL();return {result,bottom,visible}
 },{sprite,bg:src(dir+'/'+name+'-field.png'),pos,sheet});
 for(let [key,data] of Object.entries(out.result)){
 const file=dir+'/'+id+'-'+name+'-'+key;fs.writeFileSync(file+'.png',Buffer.from(data.split(',')[1],'base64'));fs.writeFileSync(file+'.json',JSON.stringify({name,viewport,pos,id,sheet,key,bottom:out.bottom,visible:out.visible,shadow:'separate ellipse',sizes:[76,80,92],sequence:'down up left right, idle 0-1 walk 2-7'}))}
}await b.close()})()
