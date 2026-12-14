import fs from 'node:fs';
export function attach(page) {
 const save=page.screenshot.bind(page)
 page.screenshot=async opts=>{
  if(new URL(page.url()).search)throw Error(page.url())
  const data=await page.evaluate(()=>{
   const root=document.querySelector('dialog[open]')||document.body
   const key=n=>n.dataset.testid||n.className||n.tagName
   const rect=n=>{const {x,y,width,height}=n.getBoundingClientRect();return [x,y,width,height].map(Math.round)}
   const targets=[...root.querySelectorAll('button,a[href],select,input,summary,[role=button],[tabindex="0"]')].filter(n=>n.getClientRects().length).map(n=>{
    const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,h=document.elementFromPoint(x,y)
    return {key:key(n),text:n.innerText?.trim().slice(0,55),rect:rect(n),focus:n===document.activeElement,hit:n.contains(h),over:h&&key(h),disabled:n.disabled}
   })
   const clips=[...root.querySelectorAll('*')].filter(n=>n.clientWidth&&n.textContent.trim()&&[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+2)).map(n=>[key(n),n.innerText?.slice(0,55),rect(n),n.scrollWidth,n.scrollHeight,getComputedStyle(n).overflow])
   return {route:location.pathname,viewport:[innerWidth,innerHeight],size:getComputedStyle(document.documentElement).fontSize,scrollY,dialogs:document.querySelectorAll('dialog[open]').length,focus:key(document.activeElement),targets,clips}
  })
  fs.writeFileSync(opts.path.replace(/\.png$/,'.probe.json'),JSON.stringify(data))
  return save(opts)
 }
}
