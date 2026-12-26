import { mountField } from '../../../web/src/home-field/mountField.js'
import { estateMap } from '../../../web/src/home-field/estate.js'
import * as art from '../../../web/src/home-field/base/art.js'
import field from '../../../app/shared/home-field/home-field-map.json'
import { grid, isPlotCell, placementGeometry } from '../../../app/shared/home-base/index.js'
import { home, mat, ids, layouts, sizes, repeated, solid } from './layouts.js'
import { details } from './details.js'
import { probe } from './probe.js'

const map = estateMap(field)
const atlas = { textures:[{frames:Array.from({length:32},(_,filename)=>({filename,frame:{}}))}] }
art.prepare(atlas)
window.estateForest = window.estateShop = true
const select = q=>document.querySelector(q)
const wait = ()=>new Promise(resolve=>requestAnimationFrame(resolve))
const frame = select('.base-frame')
const host = select('#mount')
const bounds = window.bounds
let fitRow=false
function labels(gates) {
  document.querySelectorAll('.field-gate').forEach(el=>el.remove())
  if (host.fieldGame.editing) return
  for (const {id,x,y,width,height} of gates) {
    const button=document.createElement('button')
    button.className='field-gate field-gate--'+id
    button.dataset.gate=id
    button.style.cssText=`left:${x}px; top:${y}px; width:${width}px; height:${height}px`
    button.innerHTML='<span>'+(id==='arena'?'Арена':'Путешествие · Скоро')+'</span>'
    select('.field-window').append(button)
  }
}

function prop(scene,p,preview) {
  const id=p.objectId
  if (!(id in sizes)) return art.prop(scene,p,preview)
  const {x,y,width:w,height:h}=bounds[id]
  const sprite=scene.add.image(0,0,id)
  sprite.setOrigin((x+w/2)/sprite.width,(y+h)/sprite.height)
  const shape=scene.add.container().setName(id).setSize(w,h)
  if (id!==mat) shape.add(scene.add.ellipse(0,-h*.025,w*.83,h*.15,0x182b1e,.34))
  shape.add(sprite)
  return {shape,resize(zoom) {
    const min=scene.game.editing || id===mat || fitRow ? 0 : 48/zoom
    shape.setScale(Math.max(sizes[id],min)/Math.max(w,h))
  }}
}
const assets = {
  map, atlas, critical:new Set(), suffix:'', signal:new AbortController().signal,
  terrain:map.layers.find(l=>l.id==='terrain').tiles,
  objects:map.layers.find(l=>l.id==='objects').objects,
  art:{...art,details,prop,preload(scene) {
    art.preload(scene)
    for (const id of Object.keys(bounds)) {
      if (scene.load.list.get('key',id)) continue
      assets.critical.add(id)
      scene.load.image(id,art.icon(id))
    }
  }}
}
let controller
window.ready = new Promise((resolve,reject)=>{
  controller=mountField(host,resolve,labels,()=>'thalla',assets,reject)
}).then(()=>{
  const game=host.fieldGame, scene=game.scene.scenes[0]
  const walk=scene.walk, events={hits:0,entries:[]}
  game.events.on('field-entry',e=>events.entries.push(e.gate))
  game.events.on('field-house',()=>events.hits++)
  const yard={x:2180,y:1490}
  const poses={ start:map.spawn, door:placementGeometry(home).door, back:{x:1904,y:792},
    moss:{x:1976,y:1336}, repeat:{x:2240,y:1690} }
  let cover
  window.draw=async(key,mode)=>{
    fitRow=mode==='fit'
    const items=mode==='empty'?[]:mode==='repeat'||fitRow?repeated:layouts[key]
    const edit=mode==='tray'||mode==='native'
    select('.field-hud').hidden=select('.base-tray').hidden=!edit
    frame.replaceChildren()
    for (const [i,img] of document.querySelectorAll('.base-card img').entries()) {
      const {x,y,width:w,height:h}=bounds[ids[i]]
      const scale=mode==='native'?1:Math.min(47/w,36/h)*256/40
      img.style.transform=mode==='native'?'none':`scale(${scale}) translate(${(128-x-w/2)*40/256}px,${(128-y-h/2)*40/256}px)`
    }
    walk.cancel('controls')
    cover?.destroy()
    controller.apply(items.filter(solid))
    Object.assign(walk.foot,poses[fitRow?'repeat':mode]||yard,{facing:mode==='start'?'up':'down'})
    controller.edit(edit)
    const v=scene.view
    if (edit) {
      const center=v.project({x:1832,y:1120})
      controller.pan(innerWidth/2-center.x,(innerHeight-116)/2-center.y)
      for(let r=0;r<grid.rows;r++) for(let c=0;c<grid.cols;c++) {
        if(!isPlotCell(c,r)) continue
        const occupied=items.find(p=>c>=p.col && r>=p.row && c<p.col+(p===home?2:1) && r<p.row+(p===home?2:1))
        if(occupied && (occupied.col!==c || occupied.row!==r)) continue
        const {x,y}=v.project({x:grid.x+c*grid.w,y:grid.y+r*grid.h})
        const side=(occupied===home?2:1)*grid.w*v.zoom
        const cell=document.createElement('div')
        cell.className=occupied?(solid(occupied)?'wall':'open'):''
        cell.style.cssText=`left:${x-6}px;top:${y-6}px;width:${side}px;height:${side}px`
        frame.append(cell)
      }
    }
    const p=items.find(p=>p.objectId===mat)
    if (p) {
      const {anchor}=placementGeometry(p)
      const ground=prop(scene,p,false)
      ground.resize(v.zoom)
      cover=ground.shape.setPosition(anchor.x,v.worldY(anchor.y)).setDepth(2)
    } else cover=null
    const objects=scene.children.list.filter(o=>items.some(p=>o.name===p.objectId))
    if (mode==='bare') for(const o of objects)
      for(const child of o.list) if (child.type==='Ellipse' || child.texture?.key==='gold') child.setVisible(false)
    await wait()
    await document.fonts.ready
    await wait()
    const projected=objects.map(o=>({id:o.name,x:v.origin.x+o.x*v.zoom,y:v.origin.y+o.y*v.zoom,
      w:o.displayWidth*v.zoom,h:o.displayHeight*v.zoom,depth:o.depth}))
    const rects=query=>[...document.querySelectorAll(query)].map(el=>({
      ...el.getBoundingClientRect().toJSON(),id:el.dataset.gate,overflow:el.scrollWidth>el.clientWidth
    }))
    return {projected,zoom:v.zoom,foot:controller.foot(),font:getComputedStyle(document.documentElement).fontSize,
      gates:rects('.field-gate'),buttons:edit?rects('.base-actions button'):[],
      buffer:[game.canvas.width,game.canvas.height],reduced:game.effects.reduced()}
  }
  window.probe=()=>probe(scene)
  window.testState=async()=>{await wait();await wait();return {...events,foot:controller.foot()}}
})
