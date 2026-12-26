// Local ART-Q experiment. Run from the product root. Never writes to the app.
import { chromium } from 'playwright';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const dir='.agent/home-field-workspace/candidates/art-q-v1/latest';
const raw='.agent/home-field-workspace/raw/art-q-v1';
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch();
const page=await browser.newPage();
const data={};
const sha=b=>createHash('sha256').update(b).digest('hex');
const original='.agent/home-field-workspace/supplied/thalla_stride_6825060_3.png';
const current='web/src/home-field/dev/thalla-draft.png';
const native=process.env.THALLA_SOURCE || raw+'/thalla.png';
const tasks=[['A',current,64],['B',original,64],['B128',original,128],['B192',original,192],
  ['C',native,128],['D',native,192],['house',raw+'/mushroom_house.png',512],['lamp',raw+'/mushroom_lantern.png',256]];
try {
for(const [id,file,size] of tasks){
  if(!fs.existsSync(file))continue;
  const bytes=fs.readFileSync(file);
  const {png,...info}=await page.evaluate(async({src,id,size})=>{
    const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})};
    const image=new Image();image.src=src;await image.decode();
    const w=image.width,h=image.height,source=canvas(w,h);
    source.drawImage(image,0,0);
    const keyed=id.startsWith('B'),prop=id==='house'||id==='lamp';
    const cols=prop?1:8,rows=prop?1:4;
    const pixels=source.getImageData(0,0,w,h),a=pixels.data;
    let originalSoft=0;
    for(let i=0;i<a.length;i+=4){
      if(a[i+3] && a[i+3]<255)originalSoft++;
      if(!keyed)continue;
      // Only for the warm, blue-free palette of this known magenta source.
      const [r,g,b]=[a[i],a[i+1],a[i+2]];
      const spill=Math.max(0,Math.min(r,b)-g-3);
      if(spill<3)continue;
      if(spill>=190){a[i+3]=0;continue}
      const coverage=1-(spill+3)/244;
      a[i]=(r-251*(1-coverage))/coverage;
      a[i+1]=(g-3*(1-coverage))/coverage;
      a[i+2]=(b-247*(1-coverage))/coverage;
      a[i+3]=255*coverage;
    }
    if(keyed)source.putImageData(pixels,0,0);
    function bounds(ctx,x,y,width,height){
      const d=ctx.getImageData(x,y,width,height).data;
      let l=width,r=-1,t=height,b=-1,soft=0,solid=0,magenta=0;
      for(let j=0;j<height;j++)for(let k=0;k<width;k++){
        const i=(j*width+k)*4;
        if(!d[i+3])continue;
        if(d[i+3]<255)soft++;else solid++;
        if(d[i+3]<32)continue;
        if(Math.min(d[i],d[i+2])-d[i+1]>60)magenta++;
        l=Math.min(l,k);r=Math.max(r,k);t=Math.min(t,j);b=Math.max(b,j);
      }
      return {l,t,r,b,w:r-l+1,h:b-t+1,soft,solid,magenta,edge:l===0||t===0||r===width-1||b===height-1};
    }
    const cells=Array.from({length:rows*cols},(_,i)=>{
      const x=Math.round(i%cols*w/cols),y=Math.round(Math.floor(i/cols)*h/rows);
      const cw=Math.round((i%cols+1)*w/cols)-x,ch=Math.round((Math.floor(i/cols)+1)*h/rows)-y;
      return {x,y,cw,ch,...bounds(source,x,y,cw,ch)};
    });
    const output=canvas(cols*size,rows*size);
    output.imageSmoothingQuality='high';
    // Single isotropic scale across poses. Only translate to align the feet.
    const scale=Math.min(size*.875/cells[0].h,...cells.flatMap(c=>[size*.94/c.h,size*.94/c.w]));
    for(const [i,c] of cells.entries()){
      if(c.w<1||c.h<1)continue;
      const x=i%cols*size,y=Math.floor(i/cols)*size;
      if(id==='A'){output.drawImage(image,x,y,size,size,x,y,size,size);continue}
      const dx=keyed?(size-c.cw*scale)/2:(size-(c.l+c.r+1)*scale)/2;
      const dy=size*62/64-(c.b+1)*scale;
      output.save();output.beginPath();output.rect(x,y,size,size);output.clip();
      output.drawImage(source.canvas,c.x,c.y,c.cw,c.ch,x+dx,y+dy,c.cw*scale,c.ch*scale);
      output.restore();
    }
    const frames=cells.map((_,i)=>bounds(output,i%cols*size,Math.floor(i/cols)*size,size,size));
    return {png:output.canvas.toDataURL(),source:[w,h],originalSoft,cells,frames,size};
  },{src:'data:image/png;base64,'+bytes.toString('base64'),id,size});
  const result=id==='A'?bytes:Buffer.from(png.split(',')[1],'base64');
  fs.writeFileSync(dir+'/'+id+'.png',result);
  data[id]={file,sourceHash:sha(bytes),sha256:sha(result),bytes:result.length,...info};
  const {frames,cells}=info;
  console.log(id,info.source,result.length,'bytes','edge source/output',cells.filter(f=>f.edge).length,frames.filter(f=>f.edge).length,
    'height',Math.min(...frames.map(f=>f.h)),Math.max(...frames.map(f=>f.h)),'soft/key',frames.reduce((n,f)=>n+f.soft,0),frames.reduce((n,f)=>n+f.magenta,0));
}
fs.writeFileSync(dir+'/metrics.json',JSON.stringify(data,null,2));
}finally{await browser.close()}
