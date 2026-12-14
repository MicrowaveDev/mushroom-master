import {captureScreenshot} from '../../../tests/game/screenshot-capture.js';
export async function walk(page,folder,name,n=12){
 const seen=new Set()
 const save=async suffix=>captureScreenshot(page,folder,name+'-'+suffix+'.png',{fullPage:false,preserveScroll:true,description:name+' '+suffix})
 await save('before')
 for(let i=1;i<=n;i++){
  await page.keyboard.press('Tab')
  await page.waitForTimeout(100)
  const data=await page.evaluate(()=>{
   const el=document.activeElement,b=el.getBoundingClientRect(),s=getComputedStyle(el)
   const hit=(x,y)=>el.contains(document.elementFromPoint(x,y))
   const x=b.x+b.width/2,y=b.y+b.height/2
   return {id:el.dataset.testid||el.className||el.tagName,txt:el.innerText?.trim().slice(0,32),rect:[b.x,b.y,b.width,b.height],scroll:scrollY,hit:hit(x,y),edges:[hit(x,b.y+3),hit(x,b.bottom-3)],over:document.elementFromPoint(x,y)?.className,outline:s.outline,dialog:!!el.closest('dialog'),count:document.querySelectorAll('dialog[open]').length}
  })
  console.log('TAB',name,i,JSON.stringify(data))
  const key=String(data.id).split(' ')[0]
  if(!seen.has(key)||!data.hit||!data.edges.every(Boolean))await save('tab'+i)
  seen.add(key)
 }
}
