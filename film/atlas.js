import {MathUtils} from 'three'
import world from 'world-atlas/countries-50m.json'
import {mesh} from 'topojson-client'
import {coastlines} from '../js/coast'
import {markets,origin} from '../js/content'
import {chart,chartCentre,chartWidth,chartTarget,arcControl} from '../js/world'

const {smoothstep:s,lerp:mix}=MathUtils
const turn=2*Math.PI
const point=place=>chart(place.lon,place.lat)
const home=point(origin)
// A small repeatable field of engraved paper grain and stylised hillshade.
// It's ornament, not measured elevation data.
function shading(c,w,isLand){
  const side=768, surface=document.createElement('canvas')
  surface.width=surface.height=side
  const ctx=surface.getContext('2d'), data=ctx.createImageData(side,side)
  let state=1773
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)-.5
  const heights=new Float32Array(side*side)
  for(let p=0;p<7;p++){
    const step=96>>p, n=Math.ceil(side/step)+2
    const grid=Float32Array.from({length:n*n},random)
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      const a=x/step,b=y/step
      const i=Math.floor(a), j=Math.floor(b), k=i+j*n
      const u=s(a-i,0,1),v=s(b-j,0,1)
      const f=mix(mix(grid[k],grid[k+1],u),mix(grid[k+n],grid[k+n+1],u),v)
      heights[x+y*side]+=f*(.64**p)
    }
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=x+y*side,a=heights[i]
    const lon=x/side*70+37,lat=55-y/side*70
    const ridge=s(lat+2.2*Math.sin(lon*.22+1)+a*3,26,32)
    const dust=(random()+random())*6
    const slope=(heights[i+1]-heights[i-1]+heights[i+side]-heights[i-side])||0
    const light=isLand ? 139+a*42+dust+slope*(44+178*ridge)-14*ridge
                       : 134+a*46+22*Math.sin(5*a+.17*lon)+dust
    data.data.set([light,light,light,255],4*i)
  }
  ctx.putImageData(data,0,0)
  c.save()
  c.globalCompositeOperation='overlay'
  c.globalAlpha=isLand?.67:.52
  for(let x=0;x<2;x++)c.drawImage(surface,x*w/2,0,w/2,w/2)
  c.restore()
}
// Paint the chart once, offline. Only the finished MP4 travels to the browser.
function paper(){
  const canvas=document.createElement('canvas')
  const w=canvas.width=4320,h=canvas.height=2160
  const c=canvas.getContext('2d'),unit=w/400
  function trace(rings,close=false){
    const path=new Path2D()
    for(const ring of rings){
      ring.forEach(([lon,lat],i)=>{
        const [x,y]=chart(lon,lat)
        path[i?'lineTo':'moveTo'](w/2+x*unit,h/2-y*unit)
      })
      if(close)path.closePath()
    }
    return path
  }
  const rings=coastlines(world)
  const coast=trace(rings,true)
  const shelf=trace(rings.filter(r=>r.length>60),true)
  const borders=trace(mesh(world,world.objects.countries,(a,b)=>a!==b).coordinates)
  const stroke=(path,weight,color)=>{
    c.lineWidth=unit*weight
    c.strokeStyle=color
    c.stroke(path)
  }
  c.lineJoin='round'
  // Fade into the deep ocean at the edges of the chart.
  const wash=c.createRadialGradient(w*.52,h*.37,0,w*.5,h*.48,w*.51)
  wash.addColorStop(0,'#186675')
  wash.addColorStop(.45,'#104459')
  wash.addColorStop(1,'#041929')
  c.fillStyle=wash
  c.fillRect(0,0,w,h)
  shading(c,w,false)
  const graticules=[]
  for(let lon=-180;lon<=180;lon+=15)
    graticules.push(Array.from({length:91},(_,i)=>[lon,i*2-90]))
  for(let lat=-90;lat<=90;lat+=15)graticules.push([[-180,lat],[180,lat]])
  const grid=trace(graticules)
  stroke(grid,.17,'#b3ebdf3c')
  c.fillStyle='#d1eee85c'
  for(let i=-165;i<=165;i+=15)for(let j=-75;j<=75;j+=15){
    const [x,y]=chart(i,j)
    c.fillRect(w/2+unit*x-8,h/2-unit*y-1.5,16,3)
    c.fillRect(w/2+unit*x-1.5,h/2-unit*y-8,3,16)
  }
  for(const r of [9,7,5,3])stroke(shelf,r,'#5edcc31d')
  stroke(shelf,4.5,'#d6fff628')
  c.save()
  c.translate(3,9)
  stroke(coast,1.6,'#02162877')
  c.restore()
  const gold=c.createLinearGradient(w*.32,h*.1,w*.4,h*.85)
  gold.addColorStop(0,'#b2834a')
  gold.addColorStop(.24,'#e6c78b')
  gold.addColorStop(.53,'#f4dfac')
  gold.addColorStop(1,'#b37a43')
  c.fillStyle=gold
  c.fill(coast,'evenodd')
  c.save()
  c.clip(coast,'evenodd')
  shading(c,w,true)
  stroke(grid,.14,'#92603636')
  stroke(borders,.22,'#73432278')
  c.restore()
  stroke(coast,.76,'#8c5729')
  stroke(coast,.39,'#fff0ba')
  // Soften the southern ice shelf behind the site's copy.
  c.globalCompositeOperation='destination-in'
  for(const horizontal of [true,false]){
    const grad=c.createLinearGradient(0,0,horizontal?w:0,horizontal?0:h)
    for(const [offset,alpha] of [[0,0],[horizontal?.07:.09,1],[horizontal?.93:.77,1],[horizontal?1:.935,0]])
      grad.addColorStop(offset,'rgba(0,0,0,'+alpha+')')
    c.fillStyle=grad
    c.fillRect(0,0,w,h)
  }
  return canvas
}

function disc(c,[x,y],r,color,stroke,line=1){
  c.beginPath()
  c.arc(x,y,r,0,turn)
  if(color){c.fillStyle=color;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
}
function beacon(c,center,r,t){
  const [x,y]=center
  const glow=c.createRadialGradient(x,y,0,x,y,4*r)
  glow.addColorStop(0,'#fffbc0')
  glow.addColorStop(.25,'#ffce5aaa')
  glow.addColorStop(1,'#ffa43a00')
  disc(c,center,4*r,glow)
  const pulse=(t*.78)%1
  c.save()
  c.globalAlpha*=1-pulse
  disc(c,center,r*(1.25+1.9*pulse),null,'#ffe9a2',r*.23)
  c.restore()
  disc(c,center,r*1.18,'#661122','#ffeaac',r*.32)
  disc(c,center,r*.44,'#fff3bf')
}
function compass(c,center,r,t){
  c.save()
  c.translate(...center)
  c.scale(r,r)
  c.rotate((1-s(t,.07,2.15))*-1.35)
  disc(c,[0,0],.87,'#5d081e','#fff3b9',.08)
  disc(c,[0,0],.64,null,'#dfae51',.035)
  for(let i=0;i<8;i++){
    const reach=i%2?.8:1.26
    for(const direction of [-1,1]){
      c.beginPath()
      c.moveTo(0,-reach)
      c.lineTo(.17*direction,-.16)
      c.lineTo(0,0)
      c.fillStyle=direction===1?'#d39238':'#fff2b3'
      c.fill()
    }
    c.rotate(turn/8)
  }
  disc(c,[0,0],.19,'#7e0923','#fff2b3',.055)
  c.restore()
}

export function makeAtlas(w,h,portrait){
  const texture=paper()
  const width=chartWidth(portrait)
  const routes=markets.map((place,i)=>{
    const target=point(place)
    return {target,control:arcControl(home,target),start:.56+i*.19,duration:.73+i*.078}
  })
  return (c,t)=>{
    c.save()
    c.fillStyle='#041929'
    c.fillRect(0,0,w,h)
    const pull=s(t,.14,3.24)
    // Keep the opening view over India and shorten the pullback.
    const zoom=Math.pow(width/(portrait?76:106),1-pull)
    const scale=w/width*zoom
    const cx=w*.5-scale*mix(home[0],chartTarget[0],pull)
    const cy=h*chartCentre(portrait)+scale*mix(home[1],chartTarget[1],pull)
    const screen=([x,y])=>[cx+x*scale,cy-y*scale]
    const from=screen(home)
    const unit=(portrait?w/710:w/1280)*Math.sqrt(zoom)
    c.imageSmoothingQuality='high'
    c.drawImage(texture,cx-200*scale,cy-100*scale,400*scale,200*scale)
    c.lineCap='round'
    // Evaluate each Bézier up to its moving tip so the light follows the line.
    const pins=[]
    for(const {target,control,start,duration} of routes){
      const u=s(t,start,start+duration)
      if(!u)continue
      const [a,b]=screen(control),[x,y]=screen(target)
      const p=mix(from[0],a,u),q=mix(from[1],b,u)
      const tip=[mix(p,mix(a,x,u),u),mix(q,mix(b,y,u),u)]
      c.beginPath()
      c.moveTo(...from)
      c.quadraticCurveTo(p,q,...tip)
      for(const [weight,ink] of [[4.6,'#57111199'],[2.8,'#9f3810'],[1.46,'#ffed99']]){
        c.strokeStyle=ink
        c.lineWidth=weight*unit
        c.stroke()
      }
      if(u<1){
        c.shadowColor='#ffc742'
        c.shadowBlur=12*unit
        disc(c,tip,3.2*unit,'#fffbd4')
        c.shadowBlur=0
      }else pins.push([[x,y],t-start-duration])
    }
    for(const [location,age] of pins)
      beacon(c,location,(portrait?5.8:5.3)*unit*(1+.36*Math.exp(-9*age)),age)
    compass(c,from,13*unit,t)
    // The origin title is a close-up cue. Destination labels on the website
    // are real controls that remain sharp at every viewport size.
    c.globalAlpha=1-s(t,1.1,2.12)
    c.textAlign='center'
    c.font='600 '+Math.round(unit*14)+'px Manrope'
    c.lineWidth=3*unit
    c.strokeStyle='#042338'
    c.fillStyle='#ffedbd'
    c.strokeText('I N D I A',from[0],from[1]+33*unit)
    c.fillText('I N D I A',from[0],from[1]+33*unit)
    c.globalAlpha=1
    const vignette=c.createRadialGradient(w/2,h*.34,0,w/2,h*.34,w*.7)
    vignette.addColorStop(.27,'#06172800')
    vignette.addColorStop(1,'#010f1ecd')
    c.fillStyle=vignette
    c.fillRect(0,0,w,h)
    c.restore()
  }
}
