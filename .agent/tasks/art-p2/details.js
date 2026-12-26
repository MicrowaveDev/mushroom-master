import { yardRhythm } from '../../../web/src/home-field/base/rhythm.js'
import { basin, tea, lamp } from './layouts.js'

// One scene clock, controlled choice for reproducible review. Production
// range and refractory period come from the original yardRhythm.
export function makeClock() {
  let i = 0
  const sequence = [.22,0,.6, .35,0,.8, .5,0,.35, .1,.99,.6]
  return yardRhythm(()=>sequence[i++%sequence.length])
}

export function details(scene, items) {
  const rhythm = makeClock()
  const player = scene.children.getByName('player')
  const silver = scene.add.ellipse(0,0,1,1,0xe4ddff).setDepth(11000)
  const steam = scene.add.graphics().setDepth(11000)
  const fly = scene.add.image(0,0,'gold').setDepth(11000).setTint(0xe4ff82)
  const review = window.effects = {events:[], time:0}
  const clear = () => {
    silver.setVisible(false)
    steam.clear()
    fly.setVisible(false)
    for (const {shape,glow} of items()) if (shape.name===lamp) glow.setAlpha(.26)
    review.active = null
  }
  const reset = () => { rhythm.reset(); clear() }
  function animate(delta, blocked) {
    clear()
    const {view:v, game} = scene
    if (blocked || game.editing || game.covered || document.hidden) return rhythm.reset()
    const {origin,zoom:z,area} = v
    const hero = v.bounds(player.getBounds())
    const points = new Map()
    const add = (id,x,y,glow) => {
      const px=origin.x+x*z, py=origin.y+y*z
      if (px<area.x+16 || px>area.x+area.width-16 || py<area.y+16 || py>area.y+area.height-16) return
      if (px>hero.x-16 && px<hero.x+hero.width+16 && py>hero.y-16 && py<hero.y+hero.height+16) return
      points.set(id,{x,y,glow,px,py})
    }
    for (const id of [basin,tea,lamp]) {
      const found = items().find(({shape})=>shape.name===id)
      if (!found) continue
      const { shape:s,glow } = found
      if (id===lamp) add(id,s.x,s.y+glow.y*s.scaleY,glow)
      // Measured fractions of the alpha bounds, relative to bottom center.
      else if (id===basin) add(id,s.x+s.displayWidth*.065,s.y-s.displayHeight*.50)
      else add(id,s.x+s.displayWidth*.26,s.y-s.displayHeight*.86)
    }
    add('firefly',1460,v.worldY(788))
    review.time+=delta
    const active = rhythm.update(delta,[...points.keys()])
    if (!active) return
    const {id,progress:t}=active
    const {x,y,px,py,glow} = points.get(id)
    review.active={id,t,px,py}
    if (!t) review.events.push({id,start:review.time,px,py})
    const wave=Math.sin(t*Math.PI)
    if (glow) glow.setAlpha(.26+.09*wave)
    if (id===basin) silver.setVisible(true).setPosition(x,y).setDisplaySize(8/z,1.8/z).setAlpha(.68*wave)
    if (id===tea) {
      steam.setPosition(x,y-(1+6*t)/z).setScale(1/z).lineStyle(1.45,0xffefd6,.68*wave)
      steam.beginPath()
      for (let i=0;i<12;i++) steam.lineTo(Math.sin(i*.48-t*2)*1.35,-i)
      steam.strokePath()
    }
    if (id==='firefly') fly.setDisplaySize(6/z,6/z).setVisible(true).setAlpha(.82*wave)
      .setPosition(x+(t-.5)*12/z,y-4*wave/z)
  }
  reset()
  return {reset,animate}
}
