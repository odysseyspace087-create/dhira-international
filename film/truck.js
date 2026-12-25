import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createVessel } from '../js/vessel.js'

// The tractor, trailer and running gear are modelled at 1,000 units per
// vessel unit. The container itself stays in the ship's coordinate system.
const pi = Math.PI, tau = 2*pi
const red = 0xa6102f, wine = 0x730c25, dark = 0x410b19, gold = 0xe8b256
const ivory = 0xfff0cf, steel = 0x89949a, chrome = 0xdbdfe1
const ink = 0x161e27, rubber = 0x1b1a20, seam = 0x090e16, amber = 0xff982b
const axles = [-368,-272,-176,274,370,589]
const vec = (x,y,z) => new T.Vector3(x,y,z)
const signs = [-1,1]

function batch(){
  const parts = []
  function add(geo,tint){
    if(geo.index) geo = geo.toNonIndexed()
    geo.deleteAttribute('uv')
    const pos = geo.attributes.position
    const c = new T.BufferAttribute(new Float32Array(3*pos.count),3)
    const color = new T.Color(tint)
    for(let i=0;i<c.count;i++) c.setXYZ(i,color.r,color.g,color.b)
    geo.setAttribute('color',c)
    parts.push(geo)
  }
  function box(col,x,y,z,w,h,d,r=0,a=0){
    const geo = r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d)
    add(geo.rotateZ(a).translate(x,y,z),col)
  }
  function rod(col,A,B,r,n=8){
    const a = vec(...A), b = vec(...B), dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(r,r,dir.length(),n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),dir.normalize()))
    a.lerp(b,.5)
    add(g.translate(a.x,a.y,a.z),col)
  }
  // Extrude the side or front elevation about its centre plane.
  function panel(col,points,depth,z,bevel=0,front=false){
    const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const geo = new T.ExtrudeGeometry(shape,{
      depth,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,
      bevelSegments:3,steps:1
    }).translate(0,0,z-depth/2)
    if(front) geo.rotateY(pi/2)
    add(geo,col)
  }
  function finish(){
    const geo = mergeGeometries(parts)
    parts.length = 0
    return geo
  }
  return {add,box,rod,panel,finish}
}

function runningGear(){
  const {add,box,rod,finish} = batch()
  // A cross section through the sidewalls, four tread blocks and channels.
  const profile = [[21,-11],[30,-12],[36,-11],[39,-9],[40,-8]]
  for(const z of [-5,0,5]) profile.push([40,z-.6],[38,z-.5],[38,z+.5],[40,z+.6])
  profile.push([40,8],[39,10],[35,11.5],[32,12],[25,12],[22,11],[21,10],[21,-11])
  add(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48).rotateX(pi/2),rubber)
  for(let i=0;i<36;i++){
    const a = tau*i/36
    for(const s of signs){
      add(new T.BoxGeometry(1.15,.7,4).rotateY(.22*s).translate(0,39.95,7.25*s).rotateZ(a),seam)
    }
  }
  const ring = (col,r,t,z)=>add(new T.TorusGeometry(r,t,6,44).translate(0,0,z),col)
  ring(0x34353a,33,.55,11.7)
  ring(0x34353a,25,.65,11.8)
  rod(ink,[0,0,-11],[0,0,7],22,40)
  rod(steel,[0,0,7],[0,0,10],21.8,40)
  ring(chrome,21.5,1.4,11.1)
  ring(0x47505a,19.4,.78,10)
  ring(chrome,11,.9,11)
  rod(chrome,[0,0,10],[0,0,13],10.5,24)
  rod(wine,[0,0,13],[0,0,15],6.4,18)
  rod(gold,[0,0,15],[0,0,15.6],3.5,18)
  for(let i=0;i<10;i++){
    const x = Math.cos(i*tau/10), y = Math.sin(i*tau/10)
    rod(seam,[16*x,16*y,10],[16*x,16*y,10.6],2.28,8)
    rod(ink,[8.4*x,8.4*y,13],[8.4*x,8.4*y,14.2],1.08,6)
  }
  return finish()
}

function chassis({box,rod,panel,add}){
  box(ink,-1,104,0,866,15,196)
  box(wine,0,110,0,869,5,202)
  box(ink,441,73,0,410,20,114)
  for(const x of axles){
    rod(ink,[x,40,-83],[x,40,83],10)
    rod(0x34333b,[x,40,-33],[x,40,33],19,14)
    for(const s of signs){
      box(ink,x,61,s*44,54,35,10)
      box(steel,x,83,s*55,55,4,10)
      if(x===589)continue
      add(new T.TorusGeometry(43,2,5,24,pi).translate(x,40,s*96),ink)
      box(ink,x,85,s*78,86,5,40,2)
    }
  }
  for(const s of signs){
    box(ink,-85,92,51*s,681,21,10)
    box(steel,0,100,99*s,862,4,3)
    for(let i=0;i<26;i++)box(i%2?ivory:amber,-412+i*33,106,s*101,28,3,2)
    for(const x of [-425,425]) box(steel,x,106,97*s,19,13,11,1.7)
    for(const x of [-318,-221,322])box(ink,x,75,84*s,20,16,15)
    for(const x of [-416,225])box(ink,x,44,74*s,3,64,47)
    for(const x of [-102,22,138])box(ink,x,63,80*s,6,66,7)
    for(const y of [36,64])box(chrome,22,y,s*87,276,12,6,1.5)
    box(ink,164,53,58*s,14,83,13,2)
    box(steel,164,13,58*s,31,6,27)
    box(amber,-431,85,86*s,16,16,26,2)
    box(0xd31224,-439,85,86*s,3,12,15)
    box(chrome,486,53,71*s,91,57,46,6)
    for(const x of [462,507])box(ink,x,54,s*94,6,54,4)
  }
  box(steel,-430,47,0,8,14,190,1.8)
  box(ink,-427,66,0,9,38,137)
  box(ivory,-433,66,0,1,12,43)
}

function cab(paint,glass,lights){
  const {box,panel,rod} = paint
  // Curved sleeper, forward-leaning fascia and roof fairing.
  panel(red,[[458,96],[656,96],[660,163],[639,242],[624,259],[460,259]],184,0,7)
  panel(wine,[[460,254],[630,254],[627,266],[607,285],[565,313],[525,325],[461,328]],176,0,6)
  panel(red,[[461,259],[628,259],[602,285],[566,308],[531,320],[461,325]],180,0,4)
  box(wine,543,257,0,179,6,191,2.6)
  box(red,511,332,0,101,6,125,3)
  box(ink,509,336,0,66,2,96)
  // Sloped panoramic windscreen, visor, sill and two parked wipers.
  box(ink,655.1,205,0,5,86,181,2,.257)
  glass.box(0x275371,657.4,205,0,3,76,171,1,.257)
  glass.box(0x4c7d95,650,234,0,3,13,169,1,.257)
  box(wine,647,250,0,19,8,198,3,.15)
  box(gold,650,246,0,14,2,189,.6,.15)
  box(wine,667,162,0,5,7,177,1,.257)
  for(const s of signs){
    rod(ink,[669,167,68*s],[666,174,39*s],1.1)
    rod(ink,[667,172,59*s],[667,173,7*s],1.1)
    lights.box(ivory,655,253,75*s,3,4,17)
    box(wine,455,190,s*92,9,152,17,4)
    box(dark,482,174,s*99,4,143,2)
    for(let i=0;i<6;i++)box(ink,470,135+6*i,99*s,12,3,2)
    panel(dark,[[515,99],[637,99],[651,160],[632,241],[515,241]],1,99.7*s)
    panel(red,[[517,100],[635,100],[649,160],[630,239],[517,239]],1,100.4*s)
    panel(seam,[[527,167],[646,167],[629,239],[527,239]],1.5,101.4*s,1)
    glass.panel(0x244461,[[531,171],[642,171],[625,235],[531,235]],1,103*s)
    glass.panel(0x466f86,[[531,229],[629,218],[625,235],[531,235]],1,103.8*s)
    box(ink,554,202,105*s,4,71,2)
    box(gold,549,161,101.6*s,174,3.3,2)
    box(ink,534,151,103*s,19,5,3,1.2)
    box(chrome,535,152,105*s,16,2,1)
    // Wheel arch, side steps and a slimline indicator.
    panel(red,[[441,25],[534,25],[538,58],[548,79],[572,92],[572,96],[441,96]],12,94*s,2)
    for(const y of [37,58,79]){
      box(ink,504,y,102*s,56,12,5,1)
      box(steel,505,y-5,105*s,54,4,5,1)
    }
    for(const r of [46,49]){
      paint.add(new T.TorusGeometry(r,2.1,6,28,pi).translate(589,40,s*99),r===46?ink:wine)
    }
    box(amber,630,100,s*103,12,5,3,1)
    rod(ink,[633,227,101*s],[646,220,125*s],2.1)
    rod(ink,[641,171,101*s],[647,180,125*s],2.1)
    box(ink,649,200,124*s,14,51,14,5)
    box(red,654,201,124*s,9,46,14,4)
    glass.box(0x63899a,641,204,124*s,2,33,11,1)
    box(ink,642,188,124*s,3,2,11)
    panel(gold,[[469,274],[589,274],[579,279],[469,279]],1,95*s)
    box(chrome,514,263,s*95,90,2,1)
  }
  box(red,650,66,0,33,76,198,7)
  box(wine,654,26,0,34,15,202,4)
  box(ink,656,19,0,33,6,196,2)
  panel(chrome,[[-72,151],[72,151],[52,32],[-52,32]],4,669,1.3,true)
  panel(ink,[[-69,149],[69,149],[50,34],[-50,34]],3,672,1,true)
  for(let i=0;i<10;i++){
    const y=41+10.9*i, w=99+3.6*i
    box(i===6?chrome:0x47525b,674,y,0,2,3.5,w)
    box(seam,673.5,y-3.5,0,1.6,2,w)
  }
  box(wine,674,126,0,2,12,128)
  box(ivory,675,42,0,1,10,37)
  for(const s of signs){
    box(ink,668,70,s*78,4,33,33,2)
    box(chrome,671,70,s*78,3,29,30,1)
    lights.box(0xf5ffff,673,76,s*78,2,11,26,1)
    lights.box(0xffbe4c,673,63,s*78,2,5,26)
    lights.box(ivory,671,35,s*78,2,6,23)
    box(wine,664,123,s*86,6,47,18,2)
    for(let j=0;j<4;j++)box(ink,668,109+j*9,s*86,3,4,16)
  }
}

function decal(root){
  const c = document.createElement('canvas')
  c.width = 512; c.height = 240
  const ctx=c.getContext('2d')
  ctx.textAlign='center'
  ctx.fillStyle='#fff1d5'
  ctx.font='bold 92px Georgia, serif'
  ctx.fillText('DHIRA',256,218)
  ctx.translate(256,68)
  for(let k=0;k<8;k++){
    ctx.fillStyle=k%2?'#f4c670':'#fff3d7'
    ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(0,k%2?-50:-66)
    ctx.lineTo(15,0);ctx.closePath();ctx.fill();ctx.rotate(pi/4)
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false})
  for(const s of signs){
    const label=new T.Mesh(new T.PlaneGeometry(91,42.66),mat)
    label.position.set(587,128,s*102)
    if(s<0)label.rotation.y=pi
    root.add(label)
  }
}

function contact(root){
  const c=document.createElement('canvas')
  c.width=1024;c.height=256
  const ctx=c.getContext('2d')
  ctx.translate(512,128)
  ctx.scale(1024/1420,256/380)
  function shadow(x,z,w,d,a){
    ctx.save();ctx.translate(x-110,z);ctx.scale(w,d)
    const fill=ctx.createRadialGradient(0,0,0,0,0,1)
    fill.addColorStop(0,'rgba(26,15,15,'+a+')')
    fill.addColorStop(.5,'rgba(40,23,16,'+a*.7+')')
    fill.addColorStop(1,'rgba(50,30,20,0)')
    ctx.fillStyle=fill;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  for(let i=0;i<4;i++)shadow(-278+i*265,0,298,160,.36)
  for(const x of axles)for(const s of signs){
    shadow(x,s*75,65,53,.55)
    shadow(x,s*82,31,33,.96)
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(1420,380).rotateX(-pi/2),
    new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false}))
  mesh.position.set(110,.5,0)
  root.add(mesh)
}

export function makeTruck(){
  const root=new T.Group(), tractor=new T.Group()
  const {cargo}=createVessel()
  root.add(tractor,cargo)
  cargo.position.set(0,.220,0)
  tractor.scale.setScalar(.001)
  const paint = batch(), glass = batch(), lights = batch()
  chassis(paint)
  cab(paint,glass,lights)
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.37})
  const body = new T.Mesh(paint.finish(),material)
  const windows = new T.Mesh(glass.finish(),new T.MeshStandardMaterial({vertexColors:true,roughness:.15,metalness:.15}))
  const lenses = new T.Mesh(lights.finish(),new T.MeshBasicMaterial({vertexColors:true}))
  const wheels = new T.InstancedMesh(runningGear(),new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.14}),22)
  tractor.add(body,windows,lenses,wheels)
  root.traverse(mesh=>{if(mesh.isMesh)mesh.castShadow=mesh.receiveShadow=true})
  decal(tractor)
  contact(tractor)
  const temp=new T.Object3D()
  function update(distance){
    let n=0
    for(const x of axles)for(const side of signs){
      temp.rotation.set(0,side<0?pi:0,-distance*side/.04,'YXZ')
      for(const z of x===589 ? [83] : [83,58]){
        temp.position.set(x,40,side*z)
        temp.updateMatrix()
        wheels.setMatrixAt(n++,temp.matrix)
      }
    }
    wheels.instanceMatrix.needsUpdate=true
  }
  update(0)
  return {root,cargo,update}
}
