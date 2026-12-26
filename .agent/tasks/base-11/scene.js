// Isolated camera study. Only in-memory assets, no application bootstrap.
import { mountField } from '../../../web/src/home-field/mountField.js'
import { estateMap } from '../../../web/src/home-field/estate.js'
import * as art from '../../../web/src/home-field/base/art.js'
import field from '../../../app/shared/home-field/home-field-map.json'
import { grid, isPlotCell, placementGeometry } from '../../../app/shared/home-base/index.js'
import { forms, layouts, home, mat, lamp, basin, tea, solid } from './layouts.js'

const map = estateMap(field)
const { door } = placementGeometry(home)
const atlas = { textures: [{ frames: Array.from({length:32}, (_, filename) => ({ filename, frame:{} })) }] }
art.prepare(atlas)
window.estateForest = window.estateShop = true
const select = q => document.querySelector(q)
const wait = () => new Promise(resolve => requestAnimationFrame(resolve))
const frame = select('.base-frame')
const host = select('#mount')
const name = key => key === 'a' ? 'А · Свободный двор' : 'Б · Плотный двор'

function labels(gates) {
  document.querySelectorAll('.field-gate').forEach(el => el.remove())
  if (host.fieldGame.editing) return
  for (const {id, x, y, width, height} of gates) {
    const button = document.createElement('button')
    button.className = 'field-gate'
    button.dataset.gate = id
    button.style.cssText = `left:${x}px; top:${y}px; width:${width}px; height:${height}px`
    button.innerHTML = '<span>' + (id === 'arena' ? 'Арена' : 'Путешествие · Скоро') + '</span>'
    select('.field-window').append(button)
  }
}

// Match the scene's bottom-center anchor. These envelopes are deliberately
// plain and labelled. The ground cover always renders below the player.
function shape(scene, {objectId:id}) {
  const [w,h,color,letter] = forms[id]
  const box = scene.add.rectangle(0,-h/2,w,h,color,.9).setStrokeStyle(4,0xfff6df)
  const label = scene.add.text(0,-h/2,letter,{font:'bold 45px Arial',color:'#112723'}).setOrigin(.5)
  return scene.add.container(0,0,[box,label]).setName(id)
}
const assets = {
  map, atlas, critical:new Set(), suffix:'', signal:new AbortController().signal,
  terrain:map.layers.find(l => l.id === 'terrain').tiles,
  objects:map.layers.find(l => l.id === 'objects').objects,
  art:{...art, prop:(scene,p,preview) => forms[p.objectId] ? {shape:shape(scene,p)} : art.prop(scene,p,preview)}
}
let controller
const ready = new Promise((resolve,reject) => {
  controller = mountField(host, resolve, labels, () => 'thalla', assets, reject)
})
window.ready = ready.then(async () => {
  const game = host.fieldGame
  const scene = game.scene.scenes[0]
  const walk = scene.walk
  let cover
  let hits = 0
  const entries = []
  game.events.on('field-entry', e => entries.push(e.gate))
  game.events.on('field-house', () => hits++)
  const poses = {
    empty:[{x:2180,y:1490},'До расстановки','Тот же ракурс со стороны сада.'],
    moss:[{x:1976,y:1336},'Проход по мху','Мох под ногами Тхаллы. Через эту клетку можно пройти к двери.'],
    start:[map.spawn,'Старт','Обе арки видны до выхода на участок.'],
    yard:[{x:2180,y:1490},'Вид со стороны сада','М — мох · Ч — чаша<br>И — изгородь · П — пенёк'],
    grid:[{x:2120,y:1552},'Основания','Сплошной контур — преграда. Пунктир — мох и подход к двери.'],
    door:[door,'У порога','Стопы в точке подхода. Касание поверх Тхаллы не открывает дом.'],
    back:[{x:1904,y:792},'За домом','Стопы на верхней тропе, в 40 единицах от основания.'],
    edge:[{x:2408,y:1912},'Юго-восточный край','Отсюда проверен возврат к двери, на старт и к порталам.']
  }
  window.draw = async (key, mode) => {
    const items = mode === 'empty' ? [] : layouts[key]
    const [foot,title,caption] = poses[mode]
    const edit = mode === 'grid'
    walk.cancel('controls')
    cover?.destroy()
    controller.apply(items.filter(solid))
    Object.assign(walk.foot,foot,{facing:mode === 'start' ? 'up' : 'down'})
    controller.edit(edit)
    const v = scene.view
    if (edit) {
      const center = v.project({x:1832,y:1120})
      controller.pan(innerWidth/2-center.x, (innerHeight-116)/2-center.y)
    }
    const p = items.find(p => p.objectId === mat)
    if (p) {
      const { anchor } = placementGeometry(p)
      cover = shape(scene,p).setPosition(anchor.x,v.worldY(anchor.y-35)).setDepth(2)
    } else cover = null
    frame.replaceChildren()
    const boxes = {}
    const tile = (col,row,n,kind) => {
      const {x,y} = v.project({x:grid.x+col*grid.w,y:grid.y+row*grid.h})
      const side = n*grid.w*v.zoom
      const el = document.createElement('div')
      el.className = 'cell ' + kind
      el.style.cssText = `left:${x-6}px;top:${y-6}px;width:${side}px;height:${side}px`
      frame.append(el)
      return el.getBoundingClientRect().toJSON()
    }
    if (edit) {
      for (let r=0;r<grid.rows;r++) for (let c=0;c<grid.cols;c++) {
        if (!isPlotCell(c,r) || items.some(p => c>=p.col && r>=p.row &&
          c<p.col+(p===home?2:1) && r<p.row+(p===home?2:1))) continue
        tile(c,r,1,r===5 && (c===8 || c===9) ? 'open' : '')
      }
      for (const p of items) boxes[p.objectId] = tile(p.col,p.row,p===home?2:1,solid(p)?'wall':'open')
    }
    select('header').hidden = mode === 'door' || mode === 'back' || mode === 'edge' || mode === 'moss'
    select('header b').textContent = name(key)
    select('header span').textContent = 'Макет · ' + innerWidth
    const note = key === 'a' && mode === 'yard' ? 'М — макет мха. Между фонарём и домом оставлена клетка.' : caption
    select('footer').innerHTML = '<b>'+title+'</b>'+note
    await wait()
    await wait()
    const player = scene.children.getByName('player')
    const centers = Object.fromEntries(items.map(p => {
      const {collision:b} = placementGeometry(p)
      const center = v.project({x:b.x+b.w/2,y:b.y+b.h/2})
      if(edit) {
        const box = boxes[p.objectId]
        const logical = v.fromClient({clientX:box.left+box.width/2,clientY:box.top+box.height/2},
          game.canvas.getBoundingClientRect())
        if(Math.hypot(logical.x-b.x-b.w/2,logical.y-b.y-b.h/2)>.1) throw Error(p.objectId)
      }
      return [p.objectId,center]
    }))
    return {centers,zoom:v.zoom, origin:{...v.origin}, foot:controller.foot(), player:v.bounds(player.getBounds()),
      boxes, font:getComputedStyle(document.documentElement).fontSize, gates:[...document.querySelectorAll('.field-gate')].map(e=>e.getBoundingClientRect().toJSON())}
  }

  window.probe = () => {
    const {view:v} = scene
    const toScreen = (x,y) => ({x:v.origin.x+x*v.zoom,y:v.origin.y+y*v.zoom})
    const player = scene.children.getByName('player')
    const house = scene.children.getByName(home.objectId)
    const sprite = house.list.find(o=>o.type === 'Image' && o.texture.key===home.objectId)
    const alpha = o => {
      const {a,d,tx,ty} = o.getWorldTransformMatrix()
      return (x,y) => {
        const i = Math.floor((x-tx)/a+o.displayOriginX)
        const j = Math.floor((y-ty)/d+o.displayOriginY)
        return i>=0 && j>=0 && i<o.width && j<o.height && scene.textures.getPixelAlpha(i,j,o.texture.key,o.frame.name)>16
      }
    }
    const heroMask = alpha(player)
    const homeMask = alpha(sprite)
    const lightMask = alpha(scene.children.getByName(lamp).list.find(o=>o.texture?.key===lamp))
    const cup = scene.children.getByName(basin)
    const table = scene.children.getByName(tea)
    const inside = (o,x,y) => o && Math.abs(x-o.x)<forms[o.name][0]/2 && y<=o.y && y>o.y-forms[o.name][1]
    const counts = {lampOnCup:0, homeOnTable:0, player:0, house:0, overlap:0, hit:0, intercepted:0}
    // Prefer a point near the middle of the house. For the edge test,
    // choose the rightmost house pixel within the mock table.
    const samples = {}
    for (let j=60;j<innerHeight-141;j++) for(let i=0;i<innerWidth;i++) {
      const p = {x:i,y:j}
      const {x,y} = v.invert(p)
      const py = v.worldY(y)
      const onHero = heroMask(x,py)
      const onHouse = homeMask(x,py)
      if (inside(cup,x,py) && lightMask(x,py)) counts.lampOnCup++
      if (inside(table,x,py) && onHouse) counts.homeOnTable++
      if (onHero) counts.player++
      if (!onHouse) continue
      counts.house++
      if (onHero) counts.overlap++
      const hit = game.yard.houseAt({x,y})
      if (hit) counts.hit++
      if (hit && onHero && player.depth >= house.depth) counts.intercepted++
      const sample = !hit ? 'covered' : inside(table,x,py) ? 'tableEdge' : 'visible'
      const center = toScreen(house.x, house.y-100)
      const cost = sample === 'tableEdge' ? -i : Math.hypot(i-center.x,j-center.y)
      if (!samples[sample] || cost<samples[sample].cost) samples[sample] = {x:i,y:j,cost}
    }
    return { counts, samples, hits }
  }
  window.testState = async () => {
    await wait()
    await wait()
    return {hits, entries:[...entries], foot:controller.foot()}
  }
})
