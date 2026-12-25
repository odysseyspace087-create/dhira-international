// The two halves of the chart are painted separately. A raised shoreline
// follows the same Natural Earth rings as the map on the website.
import * as T from 'three'
import {land} from '../js/geography'
import {markets,origin} from '../js/content'
import {routes} from '../js/decor'

const {smoothstep:s,lerp:mix}=T.MathUtils
const pi=Math.PI, d=.94, h=.39, width=70*d
const radiusZ=(x,y)=>-.00365*(x*x+y*y)
function point(lon,lat,alt=0){
  const x=(lon-72)*d, y=lat-20
  return new T.Vector3(x,y,radiusZ(x,y)+alt)
}
function paint(w,h,f){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  f(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
function basic(color,opts){ return new T.MeshBasicMaterial({color,toneMapped:false,...opts}) }
function add(root,geo,mat,x=0,y=0,z=0){
  const m=new T.Mesh(geo,mat)
  m.position.set(x,y,z)
  root.add(m)
  return m
}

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
  c.drawImage(surface,0,0,w,w)
  c.restore()
}
function paper(isLand){
  return paint(2688,2688,(c,w)=>{
    const unit=w/70, coast=new Path2D()
    const X=x=>(x-37)*unit,Y=y=>(55-y)*unit
    for(const ring of land){
      ring.forEach(([x,y],i)=>i ? coast.lineTo(X(x),Y(y)) : coast.moveTo(X(x),Y(y)))
      coast.closePath()
    }
    c.lineJoin='round'
    const edge=(width,style)=>{c.strokeStyle=style;c.lineWidth=width*unit;c.stroke(coast)}
    const colors=isLand ? ['#fff2d4','#e7ce9d','#b28859'] : ['#156078','#093c50','#071f34']
    const wash=c.createRadialGradient(X(70),Y(21),0,X(70),Y(21),w*.55)
    colors.forEach((color,i)=>wash.addColorStop(i/2,color))
    c.fillStyle=wash
    c.fillRect(0,0,w,w)
    shading(c,w,isLand)
    if(!isLand){
      for(let i=20;i>0;i--)edge(.3+i*.29,'#58c9bf0a')
      for(let i=1;i<=4;i++)edge(1.1+.49*i,'#b4e8d412')
      c.save()
      c.translate(.19*unit,.49*unit)
      for(let i=1;i<=15;i++)edge(i*.11,'#00152818')
      c.restore()
      edge(.67,'#00152577')
    }
    // Meridian crossings and the finer chart graduations.
    for(let j=0;j<2;j++){
      c.beginPath()
      const step=j?10:5
      for(let lon=40;lon<107;lon+=step){
        c.moveTo(X(lon),0); c.lineTo(X(lon),w)
      }
      for(let lat=-10;lat<=55;lat+=step){
        c.moveTo(0,Y(lat));c.lineTo(w,Y(lat))
      }
      c.lineWidth=j?1.2:1
      c.strokeStyle=isLand?'#8a542420':'#bee4dc2a'
      c.stroke()
    }
    c.fillStyle=isLand?'#7d532761':'#d4eee978'
    for(let lon=40;lon<107;lon+=5)for(let lat=-10;lat<55;lat+=5){
      c.fillRect(X(lon)-.14*unit,Y(lat)-1,.28*unit,2)
      c.fillRect(X(lon)-1,Y(lat)-.14*unit,2,.28*unit)
    }
    if(isLand){
      edge(.24,'#a36c38')
      edge(.143,'#fff2ae')
      edge(.045,'#b88a49')
      c.globalCompositeOperation='destination-in'
      c.fillStyle='white';c.fill(coast)
    }else{
      c.fillStyle='#bfdfdc99';c.textAlign='center'
      c.font='600 17px Manrope, Arial';c.letterSpacing='5px'
      c.fillText('ARABIAN SEA',X(65.5),Y(12.2))
      c.fillText('BAY OF BENGAL',X(89),Y(11.8))
      // An engraved wind rose with concentric brass scales.
      c.translate(X(56.6),Y(8.4));c.scale(unit,unit)
      c.strokeStyle='#e2c38e92'
      for(const r of [1.8,2.36,2.5,2.54]){
        c.beginPath(); c.lineWidth=.024;c.arc(0,0,r,0,pi*2);c.stroke()
      }
      for(let i=0;i<120;i++){
        c.beginPath()
        c.moveTo(0,-2.36);c.lineTo(0,i%5===0?-2.1:-2.27);c.stroke()
        c.rotate(pi/60)
      }
      for(let i=0;i<8;i++){
        c.beginPath()
        c.moveTo(-.32,-.32);c.lineTo(0,i%2?-1.5:-2.15);c.lineTo(.32,-.32)
        c.lineTo(0,0);c.closePath()
        c.stroke()
        c.fillStyle='#e8c99199'
        c.beginPath();c.moveTo(0,0);c.lineTo(-.32,-.32);c.lineTo(0,i%2?-1.5:-2.15);c.fill()
        c.rotate(pi/4)
      }
    }
  })
}
function surface(scene){
  for(const isLand of [false,true]){
    const g=new T.PlaneGeometry(width,70,120,120)
    const a=g.attributes.position
    for(let i=0;i<a.count;i++)a.setZ(i,radiusZ(a.getX(i),a.getY(i)))
    add(scene,g,basic(0xffffff,{map:paper(isLand),alphaTest:.45}),0,0,isLand?h:0)
  }
  const triangles=[]
  for(const ring of land)for(let i=1;i<ring.length;i++){
    const a=point(...ring[i-1]),b=point(...ring[i])
    const q=[a.x,a.y,a.z+h],p=[b.x,b.y,b.z+h]
    triangles.push(...a,...b,...q,...q,...b,...p)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(triangles,3))
  g.computeVertexNormals()
  add(scene,g,new T.MeshStandardMaterial({color:0xa47243,metalness:.2,roughness:.48,side:T.DoubleSide}))
}

function glowTexture(){
  return paint(256,256,c=>{
    const shade=c.createRadialGradient(128,128,0,128,128,128)
    shade.addColorStop(0,'#fff');shade.addColorStop(.18,'#ffbf4fa9')
    shade.addColorStop(.53,'#ff9d372b');shade.addColorStop(1,'#ff981300')
    c.fillStyle=shade;c.fillRect(0,0,256,256)
  })
}
function sprite(parent,map,w,h,mode=T.NormalBlending){
  const obj=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,
    blending:mode,toneMapped:false}))
  obj.scale.set(w,h,1)
  parent.add(obj)
  return obj
}
const brass=()=>new T.MeshStandardMaterial({color:0xe9ad52,roughness:.26,metalness:.32})
function marker(scene,place,index,glow,background){
  const at=point(place.lon,place.lat,h+.12)
  const root=new T.Group()
  scene.add(root);root.position.copy(at)
  const radius=index===0?1.03:.66
  const gold=brass()
  const disk=(r,z,tint)=>add(root,new T.CylinderGeometry(r,r,.18,64).rotateX(pi/2),
      tint,0,0,z)
  disk(radius,.035,gold)
  disk(radius*.91,.095,basic(0x78152a))
  add(root,new T.TorusGeometry(radius,.052,8,80),gold,0,0,.14)
  if(index===0){
    disk(radius*.81,.108,basic(0xffefce))
    for(const [r,phase,color] of [[.76,pi/4,0xb68028],[.97,0,0x850e29]]){
      const vs=[]
      for(let i=0;i<4;i++){
        const a=phase+i*pi/2,u=r*Math.sin(a),v=r*Math.cos(a)
        vs.push(0,0,.51, u,v,.215, .18*(u-v),.18*(u+v),.24,
                0,0,.51, .18*(u+v),.18*(v-u),.24, u,v,.215)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.computeVertexNormals()
      add(root,geo,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.55}))
    }
    add(root,new T.SphereGeometry(.137,16,12),gold,0,0,.5)
  }else{
    add(root,new T.SphereGeometry(.265,24,14),basic(0xffe6a0),0,0,.185)
  }
  const ripple=add(root,new T.RingGeometry(.964,1,96),basic(0x9f5026,{transparent:true,depthWrite:false}),0,0,.004)
  const gleam=sprite(root,glow,4,4,T.AdditiveBlending)
  gleam.position.z=.62
  const map=paint(1024,228,(c,w,h)=>{
    c.textAlign='center'
    c.font='600 147px "EB Garamond", Georgia, serif'
    const text=place.name.split(',')[0]
    c.shadowColor='#fff2cf'
    c.shadowBlur=14
    c.strokeStyle='#f5e3c8b0';c.lineJoin='round';c.lineWidth=5
    c.strokeText(text,w/2,155)
    c.fillStyle='#5d1120'
    c.fillText(text,w/2,155)
  })
  const title=sprite(scene,map,11.6,2.58)
  title.position.copy(at).add(new T.Vector3([0,1.28,-2.54][index],2.26,.49))
  if(background){
    title.scale.multiplyScalar(1.35)
    title.position.x=at.x+[-1.4,2.32,-4.9][index]
  }
  title.material.depthTest=false
  title.renderOrder=5
  return t=>{
    const progress=s(t,0,.38)
    root.visible=t>0
    root.scale.setScalar(Math.max(.001,progress))
    title.material.opacity=s(t,.04,.43)
    const rise=background?[2.9,4.42,4.54][index]:2.21+(index===1?.67:0)
    title.position.y=at.y+rise-.55*(1-s(t,0,.51))
    const pulse=(Math.max(t,0)*.74)%1
    ripple.scale.setScalar(radius*(1.08+pulse*1.23))
    ripple.material.opacity=.89*(1-pulse)
    gleam.material.opacity=.74*(1-s(t,.22,.79))
  }
}
function lane(scene,route,glow){
  // Interpolate the existing schematic sea routes in geographic coordinates.
  const points=route.map(([x,y],i)=>point(x/.01455+72.25,y/.0154+20,
        h+.17+1.78*Math.sin(pi*i/(route.length-1))))
  const curve=new T.CatmullRomCurve3(points)
  const steps=152
  const tubes=[]
  function tube(r,color,opts={}){
    const g=new T.TubeGeometry(curve,steps,r,8,false)
    tubes.push(g)
    return add(scene,g,basic(color,opts))
  }
  tube(.128,0x9c531b)
  const highlight=tube(.087,0xffdd74)
  highlight.position.z=.098
  highlight.position.y=.031
  const aura=tube(.25,0xffaf33,{blending:T.AdditiveBlending,transparent:true,opacity:.23,depthWrite:false})
  aura.renderOrder=1
  const head=sprite(scene,glow,4,4,T.AdditiveBlending)
  head.renderOrder=2
  const bead=add(scene,new T.SphereGeometry(.17,16,12),basic(0xfff6c4))
  return p=>{
    tubes.forEach(g=>g.setDrawRange(0,Math.floor(p*steps)*48))
    curve.getPointAt(p,bead.position)
    head.position.copy(bead.position)
    head.position.z+=.19
    head.material.opacity=s(p,0,.08)*(1-s(p,.9,1))
    bead.visible=p>0&&p<.99
  }
}
// Feather the southern part of the portrait chart into a single quiet
// ocean colour before the geographic dataset ends at 15 degrees south.
function extendOcean(scene){
  const wash=paint(8,512,(ctx,w,height)=>{
    const fade=ctx.createLinearGradient(0,0,0,height)
    fade.addColorStop(0,'#09364a00')
    fade.addColorStop(.23,'#09364a24')
    fade.addColorStop(.69,'#09364aeb')
    fade.addColorStop(.81,'#09364a')
    ctx.fillStyle=fade
    ctx.fillRect(0,0,w,height)
  })
  const g=new T.PlaneGeometry(90,26,90,32)
  const a=g.attributes.position
  for(let i=0;i<a.count;i++)a.setZ(i,radiusZ(a.getX(i),a.getY(i)-25)+.65)
  const veil=add(scene,g,basic(0xffffff,{map:wash,transparent:true,depthWrite:false}),0,-25,0)
  veil.renderOrder=4
}
export function makeAtlas(background=false){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,16/9,.05,148)
  scene.background=new T.Color(0x09364a)
  const key=new T.DirectionalLight(0xfff4d8,2.6)
  key.position.set(-6,8,10)
  scene.add(key,new T.HemisphereLight(0xfff4e1,0xcbb19d,1.7))
  surface(scene)
  if(background){
    extendOcean(scene)
    camera.aspect=9/16
    camera.fov=24.5
    camera.far=480
  }
  const glow=glowTexture()
  const markers=[origin,...markets].map((a,i)=>marker(scene,a,i,glow,background))
  const lanes=routes.map(a=>lane(scene,a,glow))
  return {scene,camera,update(t){
    const u=1-Math.pow(1-T.MathUtils.clamp(t/2.53,0,1),2.43)
    const track=s(t,0,2.55)
    const aim=point(mix(67.7,background?72.81:72.36,track),mix(16.8,19.1,track)+.107*t,-.65*track)
    const dist=background?12*(215/12)**u+1.46*t:4.8*(50.22/4.8)**u+.51*t
    const tilt=background?.055+.16*track-.014*t:.06+.293*track-.022*t
    if(background){
      // Shift the optical centre up as the altitude increases, without
      // pointing the lens away from India or skewing the text sprites.
      camera.setViewOffset(9,16,0,16*.17*u,9,16)
    }
    camera.position.copy(aim).add(new T.Vector3(-.85*(1-track),-dist*Math.sin(tilt),dist*Math.cos(tilt)))
    camera.lookAt(aim)
    camera.rotateZ(-.23*(1-track)+.007*(t-4))
    markers[0](t-1.22)
    markers[1](t-2.99)
    markers[2](t-3.21)
    lanes[0](s(t,1.69,3.13))
    lanes[1](s(t,1.96,3.34))
  }}
}
