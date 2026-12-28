import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Local coordinates are metres at model scale. The waterplane is Y=0.
const vec = (x,y,z) => new T.Vector3(x,y,z)
const ivory = 0xede2cc, cream = 0xfff7df, wine = 0x740d28, ochre = 0xc48630
const navy = 0x162833, slate = 0x43545a, trim = 0x351a21, grey = 0x9f9c8e
const length = .86, height = .215, width = .2

// Paint the static meshes into a single buffer per material, retaining separate
// normals for panel edges and soft shading across the curved hull.
function batch(parent, material) {
  const parts = []
  function add(geometry, tint) {
    const rgb = new T.Color(tint)
    const c = new T.BufferAttribute(new Float32Array(3*geometry.attributes.position.count),3)
    for(let i=0;i<c.count;i++) c.setXYZ(i,rgb.r,rgb.g,rgb.b)
    geometry.setAttribute('color',c)
    if(!material.map) geometry.deleteAttribute('uv')
    parts.push(geometry)
  }
  function box(tint,x,y,z,dx,dy,dz) {
    add(new T.BoxGeometry(dx,dy,dz).translate(x,y,z),tint)
  }
  function rod(tint,a,b,r=.006,sides=6) {
    const axis=b.clone().sub(a)
    const middle=a.clone().lerp(b,.5)
    const cyl=new T.CylinderGeometry(r,r,axis.length(),sides,1,true)
    cyl.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),axis.normalize()))
    add(cyl.translate(middle.x,middle.y,middle.z),tint)
  }
  function ball(tint,x,y,z,rx,ry=rx,rz=rx) {
    add(new T.SphereGeometry(1,14,9).scale(rx,ry,rz).translate(x,y,z),tint)
  }
  function flush() {
    if(!parts.length) return
    const obj = new T.Mesh(mergeGeometries(parts),material)
    obj.receiveShadow=true
    obj.castShadow=true
    parent.add(obj)
    for(const part of parts)part.dispose()
    parts.length=0
  }
  return {add,box,rod,ball,flush}
}

function canvasMap(w,h,paint) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  paint(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// One printed steel atlas for every container. The flutes, castings and door
// levers remain visible during the hand-off from a close-up to a broadside.
function steelMap() {
  return canvasMap(2048,2048,ctx=>{
    ctx.scale(2,2)
    const rect=(fill,x,y,w,h)=>{
      ctx.fillStyle=fill
      ctx.fillRect(x,y,w,h)
    }
    function panels(x,y,w,count,base='#dedede') {
      rect('#696969',x,y,w,256)
      rect('#fff',x+3,y+3,w-6,246)
      rect(base,x+5,y+8,w-10,236)
      for(let i=0;i<count;i++) {
        const d=(w-48)/count,u=x+24+i*d
        rect('#8886',u,y+16,d*.5,218)
        rect('#35090848',u,y+16,d*.12,218)
        rect('#fffd',u+d*.49,y+16,d*.09,218)
      }
      for(const a of [x+4,x+w-23]) for(const b of [y+4,y+236]){
        rect('#dddddd',a,b,19,16)
        rect('#292624',a+4,b+4,12,6)
      }
    }
    panels(0,0,1024,38)
    panels(0,256,1024,32,'#eeeeee')
    panels(256,512,256,7)
    panels(0,768,1024,38)
    rect('#777',0,512,256,256)
    for(const x of [5,130]){
      rect('#eee',x,516,120,240)
      for(let n=0;n<5;n++)rect('#c2c2c2',x+6,522+n*46,108,40)
      for(const k of [x+18,x+96]){
        rect('#555',k,517,6,237)
        rect('#eee',k,517,3,237)
        for(let n=0;n<4;n++)rect('#333',k-2,537+n*62,10,7)
        rect('#555',k,663,19,4)
      }
    }
    for(let i=0;i<4;i++){
      rect('#fff',168,551+i*9,i===0?43:27,4)
      rect('#fff',872,35+i*8,i===0?83:45,3)
      rect('#fff',40,38+i*9,32,4)
    }
    rect('#fff',952,196,30,21)
    rect('#800d29',0,768,1024,256)
    for(let i=0;i<39;i++) {
      const x=21+i*25
      rect('#5a211d77',x,782,11,224)
      rect('#d3956344',x+11,782,3,224)
    }
    ctx.fillStyle='#fff2d2'
    ctx.font='bold 114px Georgia, serif'
    ctx.textAlign='center'
    ctx.fillText('D H I R A',512,913)
    ctx.font='bold 31px Arial, sans-serif'
    ctx.fillText('I N T E R N A T I O N A L',512,960)
    rect('#fcf7de',843,800,102,4)
    rect('#fcf7de',843,810,58,4)
    rect('#fcf7de',843,820,64,4)
  })
}

function freight(batch,x,y,z,tint,branded=false) {
  const geo=new T.BoxGeometry(length,height,width)
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++){
    const face=Math.floor(i/4)
    const row=face<2?2:face<4?1:branded?3:0
    uv.setXY(i,(face===1?256:0)/1024+(4+uv.getX(i)*(face<2?248:1016))/1024,
      1-(row*256+4+(1-uv.getY(i))*248)/1024)
  }
  batch.add(geo.translate(x,y,z),tint)
  if(branded) {
    const c=geo.attributes.color
    for(let i=16;i<24;i++)c.setXYZ(i,1,1,1)
  }
}

// Hull sections run aft to forward. Widths are half beams at sea level and
// the sheer line. Keep these waterline values in sync with the bow wake.
const sections=[
  [-4.96,.137,.585,.56],[-4.86,.3,.673,.557],[-4.55,.5,.764,.552],
  [-4.2,.667,.80,.55],[-3.7,.77,.815,.55],[-2.7,.817,.825,.55],
  [-1.8,.819,.825,.55],[1,.819,.825,.55],[2,.812,.825,.55],
  [3,.76,.80,.55],[3.57,.633,.744,.55],[3.82,.54,.685,.58],
  [4.45,.26,.458,.7],[4.76,.10,.268,.757],[4.94,0,.093,.798],[5,0,.002,.809]
]
const hullPoints=[]
for(let k=0;k<sections.length-1;k++){
  const A=sections[k],B=sections[k+1]
  const C=sections[k-1]||A,D=sections[k+2]||B
  const count=1+Math.ceil((B[0]-A[0])*8)
  for(let step=0;step<count;step++){
    const t=step/count,s=t*t*(3-2*t)
    hullPoints.push(A.map((v,i)=>{
      const m=(B[i]-C[i])/(B[0]-C[0]),n=(D[i]-A[i])/(D[0]-A[0])
      return (1-s)*v+s*B[i]+t*(1-t)*(B[0]-A[0])*((1-t)*m-t*n)
    }))
  }
}
hullPoints.push(sections.at(-1))

function strip(points,next,inverse=false) {
  const geom=new T.BufferGeometry()
  const indices=[],verts=[]
  points.forEach((v,i)=>{
    verts.push(...v,...next[i])
    const n=i*2
    if(i) indices.push(n-2,n,n-1,n-1,n,n+1)
  })
  geom.setIndex(inverse ? indices.reverse() : indices)
  geom.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geom.computeVertexNormals()
  return geom
}

function hull(b) {
  const deck=side=>hullPoints.map(([x,,w,h])=>[x,h,side*w])
  b.add(strip(deck(1),deck(-1)),0x625748)
  const edges=[]
  for(const side of [-1,1]){
    const line=(y,scale,f)=>hullPoints.map(([x,w,d,h])=>
      [x, y>0?h+y-.55:y,side*scale*T.MathUtils.lerp(w,d,f)])
    const keel=line(-.38,.33,0)
    const panels=[[line(-.29,.78,0),0x902316],[line(-.17,.97,0),0x942b1f],
      [line(0,1,0),0x912f22],[line(.071,1,.19),0xb5402e],[line(.102,1,.25),trim],
      [line(.48,1,.92),wine],[line(.499,1,.95),0xe8b253],[line(.536,1,.99),wine],
      [deck(side),trim]]
    let prev=keel
    const end=[keel[0]]
    for(const [curr,c] of panels){
      b.add(strip(prev,curr,side<0),c)
      prev=curr
      end.push(curr[0])
    }
    edges.push(end)
    // Turned upper edge and paired guard rails with stanchions.
    const posts=hullPoints.filter((p,i)=>i%2===0||p[0]>3.62||i===hullPoints.length-1)
    for(let i=0;i<posts.length;i++){
      const at=(j,h)=>{
        const [x,,w,y]=posts[j]
        return vec(x,y+h,(w-.008)*side)
      }
      b.rod(cream,at(i,0),at(i,.062),.004,4)
      if(i)for(const h of [.028,.062])b.rod(ivory,at(i-1,h),at(i,h),.004,4)
    }
    for(const x of [-4.55,-3.8,-3.05,-2.5,-1.56,-.6,.3,1.22,2.15,3.08,3.82]){
      const [, ,w,y]=hullPoints.reduce((a,p)=>Math.abs(a[0]-x)<Math.abs(p[0]-x)?a:p)
      b.box(trim,x,y-.038,side*(w-.002),.12,.018,.016)
    }
    // Hawsepipe and anchor on the flared forebody.
    b.ball(trim,4.34,.49,.45*side,.089,.047,.044)
    b.rod(slate,vec(4.34,.49,.475*side),vec(4.34,.34,.42*side),.018)
    b.rod(slate,vec(4.28,.366,.46*side),vec(4.4,.353,.4*side),.017)
  }
  b.add(strip(edges[1],edges[0]),wine)
  b.ball(0x9c3222,4.71,-.16,0,.284,.143,.118)
  b.box(trim,-4.805,-.218,0,.255,.3,.04)
  b.rod(ochre,vec(-4.9,-.23,0),vec(-4.37,-.23,0),.058)
}

function bridge(b) {
  const x=-3.38
  b.box(slate,x,.61,0,.83,.11,1.53)
  b.box(ivory,x,1.158,0,.725,1.01,1.085)
  for(let f=0;f<5;f++) {
    const y=.71+f*.193
    b.box(grey,x,y,0,.764,.026,1.16)
    b.box(cream,x+.02,y+.011,0,.807,.019,1.196)
    for(const sign of [-1,1]){
      for(let i=0;i<5;i++)b.box(navy,x-.255+i*.129,y+.115,.545*sign,.07,.064,.01)
      b.box(ivory,x,y+.078,.599*sign,.78,.009,.009)
      for(const X of [-.375,-.14,.13,.38])b.box(ivory,x+X,y+.045,.597*sign,.009,.08,.009)
    }
  }
  // Panoramic bridge and wing lookouts, with overhanging eaves.
  b.box(slate,x+.085,1.667,0,.605,.036,1.735)
  b.box(cream,x+.085,1.727,0,.599,.095,1.715)
  b.box(navy,x+.085,1.838,0,.578,.136,1.676)
  for(const sign of [-1,1]){
    for(let i=0;i<15;i++) b.box(ivory,x+.085+sign*.291,1.84,-.826+i*.118,.015,.15,.012)
    for(let i=0;i<6;i++)b.box(ivory,x-.2+i*.115,1.84,.84*sign,.016,.14,.014)
    b.box(sign>0?0xb83422:0x457664,x+.06,1.912,.875*sign,.09,.039,.028)
    b.ball(cream,x-.025,2.058,.49*sign,.073)
    b.rod(grey,vec(x-.025,1.95,.49*sign),vec(x-.025,2.03,.49*sign),.028)
    b.rod(cream,vec(x+.16,1.95,.69*sign),vec(x+.16,2.178,.69*sign),.008)
    b.ball(0xdf6728,x+.048,.93,.679*sign,.244,.081,.073)
    b.box(cream,x+.05,.971,.68*sign,.174,.066,.113)
    b.box(navy,x+.05,.977,.738*sign,.109,.027,.008)
    for(const d of [-.18,.18])b.rod(cream,vec(x+.05+d,1.17,.56*sign),vec(x+.05+d,.922,.744*sign),.012)
  }
  b.box(cream,x+.085,1.923,0,.654,.06,1.771)
  b.box(grey,x+.085,1.957,0,.609,.018,1.735)
  // Exhaust stack, ventilation grilles, and engine exhaust pipes.
  b.box(wine,x-.275,1.93,0,.186,.64,.412)
  b.box(ochre,x-.275,2.118,0,.19,.032,.422)
  b.box(navy,x-.275,2.217,0,.201,.103,.435)
  for(const z of [-.144,0,.144]){
    b.rod(trim,vec(x-.275,2.213,z),vec(x-.309,2.32,z),.047,10)
  }
  for(const side of [-1,1])for(let i=0;i<5;i++){
    b.box(trim,x-.275,1.983+i*.02,.207*side,.13,.008,.01)
  }
  // Main communications mast, radars, lights and stays.
  b.box(ivory,x+.161,2.011,0,.163,.121,.275)
  const tip=vec(x+.132,2.486,0)
  b.rod(ivory,vec(x+.132,2.058,0),tip,.016)
  for(const h of [2.199,2.345]){
    b.box(cream,x+.132,h,0,.068,.022,h>2.3?.364:.536)
    b.box(slate,x+.192,h+.046,0,.043,.027,.218)
  }
  b.ball(ochre,tip.x,tip.y,0,.019)
  for(const side of [-1,1])b.rod(grey,vec(x+.05,1.95,.364*side),vec(x+.132,2.348,0),.004)
}

function deckGear(b){
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=3.736+i*.157,y=.589+i*.026
      b.box(slate,x,y,.211*side,.114,.122,.186)
      b.box(ochre,x,y+.073,.211*side,.115,.026,.19)
      b.rod(grey,vec(x,y+.1,.087*side),vec(x,y+.1,.33*side),.033,10)
    }
    for(let i=0;i<3;i++){
      b.box(navy,3.751+i*.137,.63+i*.021,.474*side,.066,.091,.064)
      b.box(grey,3.751+i*.137,.677+i*.021,.474*side,.08,.016,.076)
    }
    b.rod(grey,vec(4.398,.657,.251*side),vec(4.474,1.052,0),.006)
  }
  b.rod(ivory,vec(4.46,.666,0),vec(4.482,1.173,0),.014)
  b.box(cream,4.474,1.044,0,.032,.026,.272)
  b.ball(ochre,4.482,1.173,0,.02)
  b.rod(ivory,vec(-4.859,.55,0),vec(-4.898,.976,0),.013)
}

function lettering(root){
  const map=canvasMap(1536,128,c=>{
    c.textBaseline='middle'
    c.fillStyle='#f8f4e5'
    c.font='bold 96px Arial, sans-serif'
    c.fillText('DHIRA   INTERNATIONAL',160,69,1360)
    c.save()
    c.translate(73,64)
    for(let i=0;i<2;i++) {
      c.fillStyle=i?'#fff0c4':'#c99949'
      c.beginPath()
      for(let j=0;j<4;j++) {
        c.lineTo(0,i?-64:-48)
        c.lineTo(9,-9)
        c.rotate(Math.PI/2)
      }
      c.fill()
      c.rotate(Math.PI/4)
    }
    c.restore()
  })
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  for(const side of [-1,1]){
    const logo=new T.Mesh(new T.PlaneGeometry(2.122,.177),mat)
    logo.position.set(.09,.298,.828*side)
    if(side<0)logo.rotation.y=Math.PI
    root.add(logo)
  }
}

export function createVessel() {
  const root=new T.Group(),cargo=new T.Group()
  const landing=vec(.31,1.586,.639)
  const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.18})
  const steel=new T.MeshStandardMaterial({vertexColors:true,map:steelMap(),roughness:.71,metalness:.09})
  const b=batch(root,enamel),containers=batch(root,steel)
  hull(b)
  bridge(b)
  deckGear(b)
  lettering(root)
  const palette=[wine,0xad432c,0xe1c481,0x2f525e,0xe5dbbf,0x98332a,0x8b1e2b,
    0xca9839,0x385764,0xc56d40,0x4e7272,0xb1b3a8,0xd8d1b9,0xbf4c2e,0x84312c]
  let seed=91357
  const pick=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return palette[Math.floor(seed/4294967296*palette.length)]
  }
  // Seven bays forward, one aft. Clear the outer two rows at the ends
  // to follow the taper of the main deck and step down near the fo'c'sle.
  const bays=[[-4.294,2,2],[-2.48,3,4],[-1.55,3,4],[-.62,3,4],
    [.31,3,4],[1.24,3,4],[2.17,3,3],[3.10,2,2]]
  for(const [x,n,levels] of bays) {
    b.box(trim,x,.562,0,.9,.032,.215*(2*n+1))
    b.box(slate,x,.584,0,.897,.014,.215*(2*n+1))
    for(let row=-n;row<=n;row++) {
      const stack=levels-(row===-n&&x!==.31?1:0)
      for(let floor=0;floor<stack;floor++){
        const tint=new T.Color(pick())
        const marked=row===n&&floor===stack-1&&(x===-1.55||x===2.17)
        tint.multiplyScalar(.73+floor*.07)
        freight(containers,x,.702+floor*.221,row*.213,marked?wine:tint,marked)
      }
    }
    // Hatch coamings and lashing uprights at each bay.
    for(const side of [-1,1]){
      const z=side*(n*.213+.101)
      b.box(slate,x-.45,.67,z,.024,.214,.025)
      b.rod(grey,vec(x-.45,.584,z),vec(x-.132,.798,z),.006)
      b.rod(grey,vec(x+.45,.584,z),vec(x+.132,.798,z),.006)
    }
  }
  b.flush()
  containers.flush()
  const unit=batch(cargo,steel),frame=batch(cargo,enamel)
  freight(unit,0,0,0,wine,true)
  for(const side of [-1,1]){
    const z=side*(width/2-.003)
    for(const s of [-1,1]) {
      const x=s*(length/2-.005)
      frame.box(wine,x,0,z,.011,height,.009)
      frame.box(wine,0,s*(height/2-.003),z,length,.006,.008)
      frame.box(slate,x,height/2-.005,z,.017,.011,.013)
      frame.box(slate,x,-height/2+.005,z,.017,.011,.013)
    }
    for(let j=0;j<36;j++){
      const x=(j-17.5)*.0225
      if(Math.abs(x)>.241)frame.box(0x640d22,x,0,z+side*.0035,.004,.186,.003)
    }
  }
  unit.flush()
  frame.flush()
  cargo.position.copy(landing)
  root.add(cargo)
  return {root,cargo,landing}
}
