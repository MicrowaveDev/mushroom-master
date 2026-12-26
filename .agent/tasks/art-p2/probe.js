import { basin, lamp, tea, hedge, home } from './layouts.js'

// Test real texture coverage at integer CSS coordinates. Exclude all lights and shadows.
export function probe(scene) {
  const {view:v,game}=scene
  const get=id=>scene.children.getByName(id)
  const sprite=group=>group.list.find(o=>o.texture?.key===group.name)
  function mask(o) {
    const {a,d,tx,ty}=o.getWorldTransformMatrix()
    const {width:w,height:h}=o
    const {cutX,cutY,source}=o.frame
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const ctx=canvas.getContext('2d')
    ctx.drawImage(source.image,cutX,cutY,w,h,0,0,w,h)
    const {data}=ctx.getImageData(0,0,w,h)
    return (x,y)=>{
      const i=Math.floor((x-tx)/a+o.displayOriginX), j=Math.floor((y-ty)/d+o.displayOriginY)
      return i>=0 && j>=0 && i<w && j<h && data[(j*w+i)*4+3]>16
    }
  }
  const hedges=scene.children.list.filter(o=>o.name===hedge).map(o=>mask(sprite(o)))
  const repeat=hedges.length>1
  const hero=mask(get('player'))
  const house=mask(sprite(get(home.objectId)))
  const [light,cup,table]=repeat?[]:[lamp,basin,tea].map(id=>mask(sprite(get(id))))
  const counts={lampOnCup:0, cup:0, houseOnTable:0, table:0, tableHits:0, hero:0, house:0,
    onDoor:0, hit:0, intercepted:0, hedgeOverlap:0, hedges:hedges.map(()=>0)}
  const samples={}
  function pick(type,i,j,id) {
    const o=get(id)
    const cost=Math.hypot(i-(v.origin.x+o.x*v.zoom),j-(v.origin.y+(o.y-o.displayHeight*.48)*v.zoom))
    if(!samples[type] || cost<samples[type].cost) samples[type]={x:i,y:j,cost}
  }
  for(let j=0;j<innerHeight;j++) for(let i=0;i<innerWidth;i++) {
    const p=v.invert({x:i,y:j})
    const x=p.x, y=v.worldY(p.y)
    let n=0
    for(let k=0;k<hedges.length;k++) if(hedges[k](x,y)) {counts.hedges[k]++; n++}
    if(n>1) counts.hedgeOverlap++
    if(repeat) continue
    const onHero=hero(x,y), onHouse=house(x,y), onTable=table(x,y)
    if(cup(x,y)) {
      counts.cup++
      if(light(x,y)) counts.lampOnCup++
    }
    if(onTable) {
      counts.table++
      if(onHouse) counts.houseOnTable++
      if(game.yard.houseAt(p)) {counts.tableHits++;pick('edge',i,j,tea)}
      else if(!onHero) pick('stump',i,j,tea)
    }
    if(onHero) counts.hero++
    if(!onHouse) continue
    counts.house++
    const hit=game.yard.houseAt(p)
    if(hit) counts.hit++
    if(onHero && get('player').depth>=get(home.objectId).depth) {
      counts.onDoor++
      if(hit) counts.intercepted++
      pick('covered',i,j,home.objectId)
    } else if(hit && !onTable) pick('visible',i,j,home.objectId)
  }
  return {counts,samples}
}
