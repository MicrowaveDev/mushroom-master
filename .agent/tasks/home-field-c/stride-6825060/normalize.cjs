const fs=require('fs'),{chromium}=require('playwright'),hash=f=>require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async()=>{
const source='.agent/home-field-workspace/supplied/thalla_stride_6825060_3.png',target=source.replace('.png','.ground18.png');
const palette=['24130f','391d12','502a18','67381f','814527','9c562e','ba6b39','d88047','e79a5b','f2af70','9a704e','c09167','d8b08b','ebcdac','f8e4cc','fff8e9','e9a130','ffda65'];
const b=await chromium.launch(),page=await b.newPage();
const output=await page.evaluate(async({data,palette})=>{
 const im=new Image();im.src=data;await im.decode();
 const canvas=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')};
 let g=canvas(im.width,im.height);g.drawImage(im,0,0);
 let px=g.getImageData(0,0,im.width,im.height).data,c=canvas(512,256),o=c.createImageData(512,256);
 const colors=palette.map(x=>x.match(/../g).map(a=>parseInt(a,16)));
 for(let y=0;y<256;y++)for(let x=0;x<512;x++){
 let sum=[0,0,0],n=0;
 for(let a=0;a<8;a++)for(let b=0;b<8;b++){
 let k=4*(Math.floor((x+(a+.5)/8)*im.width/512)+im.width*Math.floor((y+(b+.5)/8)*im.height/256)),[r,m,t]=px.subarray(k,k+3);
 if(t>m+60&&r>m+60)continue;
 n++;sum[0]+=r;sum[1]+=m;sum[2]+=Math.min(t,m+5)}
 let rgb=[255,0,255],best=Infinity;
 if(n>=31){for(let color of colors){let dist=color.reduce((s,v,j)=>s+(v-sum[j]/n)**2,0);if(dist<best){best=dist;rgb=color}}}
 o.data.set([...rgb,255],4*(y*512+x))}
 
 // Normalize bottom padding only. Keep all original foreground pixels.
 let out=c.createImageData(512,256);
 for(let i=0;i<32;i++){
 const ix=i%8*64,iy=(i>>3)*64;
 const at=(x,y)=>4*((iy+y)*512+x+ix);
 let bottom=-1,top=64;
 for(let y=0;y<64;y++)for(let x=0;x<64;x++)if(o.data[at(x,y)+2]!==255){bottom=y;top=Math.min(top,y)}
 let dy=61-bottom;if(top+dy<1)throw Error('crop');
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
 const j=at(x,y-dy);
 out.data.set(y-dy<0||y-dy>63?[255,0,255,255]:o.data.subarray(j,j+4),at(x,y))}
 }
 c.putImageData(out,0,0);return c.canvas.toDataURL()
},{data:'data:image/png;base64,'+fs.readFileSync(source).toString('base64'),palette});
await b.close();fs.writeFileSync(target,Buffer.from(output.split(',')[1],'base64'),{flag:'wx'});
console.log(JSON.stringify({source,sourceHash:hash(source),target,targetHash:hash(target),palette,method:'Entire atlas area sampling 8x8, remove magenta contamination, nearest warm RGB palette 18 plus chroma. Normalize bottom padding to 2px without altering foreground pixels. No pose edits or redrawing.'},null,2))})()
