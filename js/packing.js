import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import logoSource from '../assets/dhira-logo.jpeg'

const {lerp:mix,smoothstep:ease,clamp}=T.MathUtils
const pi=Math.PI, tau=2*pi
const W=3.5,D=2.32,H=1.68,TK=.032
const sample=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function texture(w,h,paint){
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  paint(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function cardboard() {
  const rand=sample(219)
  return texture(512,512,(c,w,h)=>{
    const pixels=c.createImageData(w,h)
    for(let n=0;n<w*h;n++){
      const light=rand()*25-13+Math.sin(n*.48)*2.8
      pixels.data.set([188+light,139+light*.85,90+light*.65,255],n*4)
    }
    c.putImageData(pixels,0,0)
    for(let i=0;i<5000;i++){
      const x=rand()*w,y=rand()*h
      c.lineWidth=rand()+.2
      c.strokeStyle=rand()>.5?'#5c3e222b':'#fcdb9f36'
      c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*6-3,y+rand()*4);c.stroke()
    }
  })
}

function brand(logo) {
  return texture(1024,490,(c,w,h)=>{
    c.fillStyle='#fffaf0'; c.fillRect(0,0,w,h)
    c.strokeStyle='#be943e'; c.lineWidth=4; c.strokeRect(14,14,w-28,h-28)
    c.drawImage(logo,115,155,1030,875,34,86,352,300)
    c.fillStyle='#b68a38'; c.fillRect(407,76,3,334)
    c.textAlign='center';c.fillStyle='#790d23'
    c.font='600 70px Garamond,Georgia';c.fillText('Indian Spices',708,211)
    c.font='700 24px Manrope,Arial'; c.letterSpacing='6px'; c.fillText('ASSORTED',711,123)
    c.fillRect(486,248,444,2)
    c.fillStyle='#403326'; c.font='bold 24px Arial'; c.letterSpacing='4px'; c.fillText('PRODUCT OF INDIA',709,319)
    c.fillStyle='#ab7d2a'; c.font='600 20px Manrope,Arial';c.fillText('SPICES',708,383)
  })
}
function sidePrint(){
  return texture(640,370,(c,w,h)=>{
    c.fillStyle='#feeeda';c.fillRect(0,0,w,h);c.fillStyle='#382a20'
    c.font='bold 33px Arial';c.fillText('DHIRA  /  INDIA',32,58)
    c.fillRect(32,85,570,3)
    c.font='26px Arial';c.fillText('INDIAN SPICES',32,135)
    const rand=sample(1104)
    for(let x=32;x<604;){
      const b=1+Math.floor(rand()*6)
      c.fillRect(x,174,b,88);x+=b+1+Math.floor(rand()*4)
    }
    c.font='bold 23px Arial';c.fillText('KEEP DRY',32,323)
    c.fillText('THIS SIDE UP',396,323)
  })
}
function ribbon(){
  return texture(1024,96,(c,w,h)=>{
    c.fillStyle='#730b20'; c.fillRect(0,0,w,h)
    c.fillStyle='#e2bc6e';c.fillRect(0,6,w,3);c.fillRect(0,h-9,w,3)
    for(let i=0;i<4;i++){
      c.fillStyle='#fff9e8'
      c.font='600 42px Garamond, Georgia';c.textAlign='center'
      c.fillText('DHIRA',i*256+128,63)
      c.fillStyle='#dcac53';c.font='36px Georgia';c.fillText('✦',i*256+27,61)
    }
  })
}
function shadowTexture(){
  return texture(256,256,c=>{
    const gradient=c.createRadialGradient(128,128,0,128,128,128)
    gradient.addColorStop(0,'#361500c0');gradient.addColorStop(.62,'#40190056')
    gradient.addColorStop(1,'#481e0000');c.fillStyle=gradient;c.fillRect(0,0,256,256)
  })
}

// Each pod is a tapered, irregular surface around a curved axis with a dry calyx
// and stem. Both parts share the same instanced transform and vertex colour map.
function podGeometry(variant) {
  const phase=variant*1.7
  const length=.87+variant*.013
  const bend=(s)=>.07*Math.sin((s-.21)*4.5+phase)+.07*s*s
  const arc=(s)=>.023*Math.sin(s*5.7+phase)
  const body=new T.BufferGeometry(),pos=[],indices=[],color=[]
  const rows=25,cols=11
  const dye=new T.Color()
  for(let j=0;j<=rows;j++){
    const s=j/rows
    const tip=Math.pow(1-s,.67)
    const base=.09*(1+variant*.018)*tip*(.68+.68*ease(s,0,.135))
    for(let k=0;k<cols;k++){
      const a=k*tau/cols
      const furrow=Math.sin(5*a+2*Math.sin(s*4+phase)+s*4)
      const fold=Math.sin(s*76+Math.cos(2*a)*3+phase)+.42*Math.cos(133*s+4*a)
      const r=base*(1+.15*furrow+.09*fold+.11*Math.sin(2*a+3*s))
      pos.push((s-.5)*length,arc(s)+r*.92*Math.cos(a),bend(s)+r*Math.sin(a))
      dye.setHex(variant%2?0xdf1a07:0xbd0f05).multiplyScalar(.85+.21*furrow+.23*fold)
      color.push(dye.r,dye.g,dye.b)
      const n=j*cols+k,m=j*cols+(k+1)%cols
      if(j<rows) indices.push(n,m,n+cols,m,m+cols,n+cols)
    }
  }
  body.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  body.setAttribute('color',new T.Float32BufferAttribute(color,3))
  body.setIndex(indices);body.computeVertexNormals()
  const path=new T.CatmullRomCurve3([new T.Vector3(-length*.47,arc(0),bend(0)),
    new T.Vector3(-length*.56,arc(0)+.017,bend(0)-.029),
    new T.Vector3(-length*.645,arc(0)+.028,bend(0)-.036),
    new T.Vector3(-length*.71,arc(0)+.018,bend(0)-.022)])
  const stem=new T.TubeGeometry(path,7,.011,6,false)
  const cap=new T.SphereGeometry(.063,8,4).scale(.97,.96,.96).translate(-length*.5,arc(0),bend(0))
  for(const g of [stem,cap]){
    g.deleteAttribute('uv')
    const c=[]
    for(let n=0;n<g.attributes.position.count;n++)c.push(.39,.208,.054)
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  }
  return mergeGeometries([body,stem,cap])
}
function makeChillies(root,assorted) {
  const rand=sample(725), specs=[], variants=4
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.04})
  for(let tier=0;tier<4;tier++){
    for(let i=0;i<10;i++){
      for(let lane=assorted?1:0;lane<(assorted?2:3);lane++){
        const x=(lane-1)*.998+(rand()-.5)*(assorted?.08:.273), z=(i-4.5)*.208+(rand()-.5)*.16
        const y=.86+tier*.178+rand()*.055
        const room=Math.min(1.08,Math.max(.07,(1.05-Math.abs(z))*1.87))
        const end= new T.Euler((rand()-.5)*2.3,(rand()>.5?pi:0)+(rand()-.5)*room*2.3,(rand()-.5)*.187,'YXZ')
        const spin=new T.Euler(rand()*3-1.5,rand()*2-1,rand()*3-1.5)
        const start = tier===0?-.1:.093+tier*.042+rand()*.042
        specs.push({x,y,z,end,spin,start,scale:(assorted?.745:.817)+rand()*.21,
          time:.046+rand()*.013,drop:3.4+rand()*2, offset:(rand()-.5)*(assorted?.21:.47)})
      }
    }
  }
  const dummy=new T.Object3D()
  const batches=Array.from({length:variants},(_,i)=>{
    const batch= new T.InstancedMesh(podGeometry(i),skin,specs.length/variants)
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.castShadow=batch.receiveShadow=true
    root.add(batch)
    for(let n=0;n<batch.count;n++)batch.setColorAt(n,new T.Color(1,.94,.88).multiplyScalar(.58+rand()*.55))
    return batch
  })
  let last=-1
  return p=>{
    const step=clamp(p,.12,.329)
    if(last===step)return
    last=step
    specs.forEach(({x,y,z,end,spin,start,scale,time,drop,offset},n)=>{
      const t=clamp((step-start)/time,0,1)
      const left=1-t, settle=clamp((step-start-time)/.016,0,1)
      // Accelerated descent and a short damped rebound, deterministic in reverse.
      const bump=.068*Math.sin(pi*settle)*(1-settle)
      dummy.position.set(x+left*offset,y+(1-t*t)*drop+bump,z+left*(.25-z*.32))
      dummy.rotation.set(end.x+spin.x*left,end.y+spin.y*left,end.z+spin.z*left+bump*.7,'YXZ')
      dummy.scale.set(scale,scale*1.12,scale*1.09)
      dummy.updateMatrix()
      batches[n%variants].setMatrixAt(Math.floor(n/variants),dummy.matrix)
    })
    for(const batch of batches)batch.instanceMatrix.needsUpdate=true
  }
}

export async function packingScene(assorted=false) {
  const logo=new Image()
  logo.src=logoSource
  await logo.decode()
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.05,35)
  const root=new T.Group()
  scene.add(root)
  const paper=cardboard()
  const kraft=new T.MeshStandardMaterial({map:paper,bumpMap:paper,bumpScale:.012,roughness:.9})
  const inner=kraft.clone()
  inner.color.set(0x765441)
  function add(group,geo,mat,x,y,z) {
    const item=new T.Mesh(geo,mat)
    item.position.set(x,y,z)
    item.castShadow=item.receiveShadow=true
    group.add(item)
    return item
  }
  function panel(parent,w,h,d,x,y,z,mat=kraft){
    return add(parent,new RoundedBoxGeometry(w,h,d,1,.009),mat,x,y,z)
  }
  for(const side of [-1,1]){
    panel(root,W,H+TK,TK,0,(H+TK)/2,side*(D-TK)/2)
    panel(root,TK,H,D-2*TK,side*(W-TK)/2,H/2,0)
  }
  panel(root,W-.064,.76,D-.064,0,.38,0,inner)
  const ink=map=>new T.MeshStandardMaterial({map,roughness:.77})
  const front=add(root,new T.PlaneGeometry(2.69,1.29),ink(brand(logo)),0,.84,D/2+.003)
  front.castShadow=false
  const side=add(root,new T.PlaneGeometry(1.46,.84),ink(sidePrint()),W/2+.004,.75,0)
  side.rotation.y=pi/2
  side.castShadow=false
  const dark=new T.MeshStandardMaterial({color:0x794927,roughness:.9})
  const flaps=[]
  for(let n=0;n<4;n++){
    const fold=new T.Group(), end=n<2, sign=n%2?1:-1
    fold.position.set(end?sign*(W-TK)/2:0,end?H:H+TK,end?0:sign*(D-TK)/2)
    fold.rotation.y=end?sign*pi/2:sign===1?0:pi
    const hinge=new T.Group()
    fold.add(hinge);root.add(fold)
    const len=D/2-.019, width=end?D-.07:W-.014
    panel(hinge,width,len,TK,0,len/2,0)
    panel(hinge,width-.003,.003,TK*.59,0,len+.001,0,dark)
    flaps.push(hinge)
  }
  const strip=ribbon()
  const tape=add(root,new T.PlaneGeometry(W,.355),ink(strip),0,H+TK*1.55+.004,0)
  tape.rotation.x=-pi/2;tape.castShadow=false
  const sideSeal=add(root,new T.PlaneGeometry(.355,.36),new T.MeshStandardMaterial({color:0x730b20}),W/2+.006,H-.126,0)
  sideSeal.rotation.y=pi/2
  const fall=makeChillies(root,assorted)
  const shade=new T.MeshBasicMaterial({map:shadowTexture(),transparent:true,depthWrite:false})
  const shadow=add(root,new T.PlaneGeometry(W*1.68,D*1.76),shade,.06,-.007,.07)
  shadow.rotation.x=-pi/2;shadow.castShadow=shadow.receiveShadow=false
  const light=new T.DirectionalLight(0xfff9e7,2.35)
  light.position.set(-4,6,6)
  light.castShadow=true
  light.shadow.mapSize.set(768,768)
  Object.assign(light.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5,near:.5,far:15})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias=.009; light.shadow.bias=-.00018
  light.shadow.radius=3;light.shadow.intensity=.78
  const rim=new T.DirectionalLight(0xffeedb,1.3)
  rim.position.set(2,3,-3)
  scene.add(light,rim,new T.HemisphereLight(0xfff9ee,0xe9c191,1.12))
  return {scene,camera,update(p){
    const load=ease(p,.113,.336)
    const fold=ease(p,.317,.431)
    const handover=ease(p,.432,.495)
    fall(p)
    flaps.forEach((hinge,i)=>{
      const t=ease(p,[.308,.315,.346,.357][i],[.352,.36,.388,.404][i])
      hinge.rotation.x=mix([.62,.55,.73,1.09][i],-pi/2,t)
    })
    const seal=ease(p,.403,.445)
    tape.visible=seal>0
    tape.scale.x=Math.max(.001,seal)
    tape.position.x=-(1-seal)*W*.5
    strip.repeat.x=seal
    const wrap=ease(p,.443,.451)
    sideSeal.visible=wrap>0
    sideSeal.scale.y=wrap
    sideSeal.position.y=H+.05-.18*wrap
    const a=mix(.67,.32,load)+.29*fold-.42*handover
    const elevation=mix(.48,.8,load)-.44*fold-.19*handover
    const radius=mix(14.1,13.4,load)-2.85*fold-3.35*handover
    const aim=1.48-.22*load-.4*fold
    camera.position.set(radius*Math.sin(a)*Math.cos(elevation),aim+radius*Math.sin(elevation),radius*Math.cos(a)*Math.cos(elevation))
    camera.lookAt(0,aim,0)
  }}
}
