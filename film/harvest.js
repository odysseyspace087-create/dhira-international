import * as T from 'three'
import photoURL from '../assets/harvest-source.png'
import {packingScene} from '../js/packing'
import {podGeometry,chilliMaterial} from './pepper'
import {S,Q,clamp,mix,vec,orbit,texture,random,mesh,pi,cos,sin,light,vignetteTexture} from './common'

function dust(scene,count,range,mote,seed){
  const rnd=random(seed),g=new T.BufferGeometry(),pos=[],tint=[]
  for(let i=0;i<count;i++){
    pos.push((rnd()-.5)*range,(rnd()-.5)*range,(rnd()-.5)*range)
    const strength=(.1+.9*rnd()**4)
    tint.push(strength,strength*mix(.35,.84,rnd()),strength*.27)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  const m=new T.PointsMaterial({map:vignetteTexture('#ffffff','#ffffff00'),size:mote,
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const obj=new T.Points(g,m);scene.add(obj)
  return obj
}

// A short lens move through foliage into the centre pepper in the harvest still.
export async function farm(){
  const photo=await new T.TextureLoader().loadAsync(photoURL)
  photo.colorSpace=T.SRGBColorSpace
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,16/9,.01,10)
  mesh(scene,new T.PlaneGeometry(3,2),new T.MeshBasicMaterial({map:photo}))
  const rnd=random(241),leaves=[]
  for(let n=0;n<14;n++){
    const g=new T.PlaneGeometry(1,1,22,8),v=g.attributes.position,cols=[]
    for(let i=0;i<v.count;i++){
      const s=v.getX(i)+.5,u=2*v.getY(i),curve=sin(s*pi)**.86
      v.setXYZ(i,s,curve*.17*u-.16*s*s,curve*(.105*Math.abs(u)+.1*sin(s*3)))
      const k=.45+.3*s+.13*sin(92*s+9*Math.abs(u))**12+(u===0?.36:0)
      cols.push(k*.19,k*.27,k*.026)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(cols,3))
    const leaf=mesh(scene,g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
    const sign=n%2?1:-1,ang=n%4<2?1:-1
    leaf.position.set(sign*(.91+rnd()*.3),ang*(.62+rnd()*.2),.55+.55*rnd())
    leaf.rotation.set(rnd()*.6-.3,rnd()*.25,(sign>0?pi:0)+sign*ang*(.23+rnd()*.59))
    leaf.scale.setScalar(.46+rnd()*.24)
    leaves.push([leaf,leaf.rotation.z])
  }
  const pollen=dust(scene,490,2.75,.013,633)
  pollen.position.z=.65
  return {scene,camera,update(t){
    const push=Q(t,1.02,2.27),drift=t/2
    const d=2.59*Math.exp(-.23*drift-3.18*push)
    orbit(camera,vec(-.025-.13*drift-.029*push,.06+.065*push,0),-.058+.07*drift,.036-.033*drift,d,.017-.029*drift-.12*push)
    for (const [leaf,angle] of leaves)leaf.rotation.z=angle+.055*sin(1.7*t+angle*8)
    pollen.rotation.z=.08*t;pollen.position.y=t*.053;pollen.material.opacity=.46*(1-push)
    return {focus:d,blur:44,zoom:.003+.145*sin(pi*push)}
  }}
}

// The two wordmarks are typeset at the same scale in texture space.
// The lens can move right through the print and out of the shipping container.
function cartonLabel(){
  return texture(4096,1964,(c,w,h)=>{
    c.scale(4,4)
    c.fillStyle='#800d29';c.fillRect(0,0,1024,491)
    c.lineWidth=2;c.strokeStyle='#e8bc69'
    c.strokeRect(15,15,994,461);c.strokeRect(22,22,980,447)
    c.fillStyle='#fbcd76';c.textAlign='center'
    c.font='600 21px Manrope';c.letterSpacing='5px'
    c.fillText('PRODUCT OF INDIA',512,88)
    c.letterSpacing='0px'
    c.fillRect(80,78,215,1.5);c.fillRect(729,78,215,1.5)
    c.fillStyle='#fff2d2';c.font='bold 114px Georgia';c.fillText('D H I R A',512,244)
    c.font='bold 31px Arial';c.fillText('I N T E R N A T I O N A L',512,291)
    c.fillStyle='#fbcd76';c.font='italic 500 57px Garamond';c.fillText('Whole dried chillies',512,405)
    c.font='46px Georgia';c.fillText('✦',140,401);c.fillText('✦',884,401)
    const rnd=random(842)
    for(let i=0;i<100000;i++){
      c.fillStyle=rnd()>.42?'#eed6ad12':'#23040229'
      c.fillRect(rnd()*1024,rnd()*491,.45,.65)
    }
  })
}

function worktop(scene){
  const rnd=random(143)
  const map=texture(2048,2048,(c,w,h)=>{
    const img=c.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=4*(x+y*w),grain=rnd()*16-8+2.4*sin(3*x+2*sin(y*.017))
      const stripe=(x+.58*y)%300
      const beam=1-.32*(1-S(stripe,0,83))-.32*S(stripe,214,300)
      const pool=1-.63*S(Math.hypot(x-1024,y-1024),170,945)
      const l=grain+(beam*.38+.62)*pool*195
      img.data[k]=l+19;img.data[k+1]=l*.84+12;img.data[k+2]=l*.64+10;img.data[k+3]=255
    }
    c.putImageData(img,0,0)
  })
  const ground=new T.PlaneGeometry(96,96).rotateX(-pi/2)
  const uv=ground.attributes.uv
  for(let n=0;n<uv.count;n++)uv.setXY(n,4*uv.getX(n)-1.5,4*uv.getY(n)-1.5)
  const plane=mesh(scene,ground,new T.MeshStandardMaterial({map,transparent:true}),0,-.015,0)
  plane.receiveShadow=true
  const model=new T.InstancedMesh(new T.IcosahedronGeometry(.06,1),new T.MeshStandardMaterial({roughness:.61}),135)
  const temp=new T.Object3D()
  for(let i=0;i<model.count;i++){
    const s=.32+.8*rnd()
    const a=i%2===0?1:-1
    temp.position.set(a*(2.2+rnd()*1.8),.053*s-.014,rnd()*4.9-2.3)
    temp.rotation.set(rnd(),rnd(),rnd());temp.scale.setScalar(s)
    temp.updateMatrix()
    model.setMatrixAt(i,temp.matrix);model.setColorAt(i,new T.Color([0x352218,0x44261a,0x2d1a19,0x614028,0xb9925f][i%5]))
  }
  model.castShadow=true;model.receiveShadow=true;scene.add(model)
  const skin=chilliMaterial()
  for(let k=0;k<9;k++){
    const x=(k%2?1:-1)*(2.52+rnd()*.97),z=(k%3-1)*1.46+(rnd()-.5)*.53
    const pod=mesh(scene,podGeometry(k%4),skin,x,.071,z)
    pod.rotation.set(1.3,rnd()*2*pi,.01,'YXZ')
    pod.castShadow=pod.receiveShadow=true
  }
  return plane
}

export async function harvest(){
  const pack=await packingScene()
  const {scene,camera,front,root}=pack
  front.material.map=cartonLabel()
  front.material.roughness=.84
  const rnd=random(277)
  camera.fov=36;camera.near=.012;camera.updateProjectionMatrix()
  const back=vignetteTexture('#b44f1d','#20090c')
  scene.background=back
  const hero=mesh(scene,podGeometry(0,true),chilliMaterial())
  hero.castShadow=hero.receiveShadow=true
  const sun=scene.children.find(o=>o.castShadow&&o.isDirectionalLight)
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.0035
  const rim=light(scene,0xffcd78,4,vec(2,2,-4))
  const glint=light(scene,0xfff5de,1,vec(-2,3,1))
  const motes=dust(scene,2350,2.8,.009,1682)
  const seeds=new T.InstancedMesh(new T.SphereGeometry(1,13,9).scale(.018,.005,.021),new T.MeshStandardMaterial({roughness:.69}),105)
  const specs=Array.from({length:seeds.count},(_,i)=>{
    seeds.setColorAt(i,new T.Color().setHSL(.095+rnd()*.045,.78,.49+rnd()*.27))
    return {theta:rnd()*2*pi,r:.23+1.12*rnd(),y:rnd()-.5,size:.14+rnd()**2*1.11}
  })
  const tmp=new T.Object3D()
  scene.add(seeds)
  const baseGroup=new T.Group();scene.add(baseGroup)
  const table=worktop(baseGroup)
  return {scene,camera,update(t){
    const unveil=1-Math.exp(-3.24*Math.max(0,t-1.79)), drop=Q(t,3.78,6.13)
    const fall=clamp((t-4.08)/1.88,0,1)
    const pouring=Q(t,4.09,6.14),fold=Q(t,6.04,7.65),dive=Q(t,7.59,8.738)
    const p=t<6.13?mix(.077,.307,(t-4.1)/2.03):mix(.307,.457,clamp((t-6.13)/1.55,0,1))
    pack.update(p)
    const a=(t-1.72),spin=Q(t,1.65,5.54)
    const bloom=Q(t,3.55,4.99)
    hero.position.set(.098+.06*sin(a*1.9),6.95-.36*spin-5.065*fall*fall+.072*sin(pi*clamp((t-5.96)/.225,0,1)),.09+.23*spin)
    hero.rotation.set(.27+2.86*spin+.23*sin(a*2)*(1-drop),.11-.56*spin+.37*sin(a*1.9)*(1-drop),-.94+1.55*spin-.57*drop,'YXZ')
    const glare=1-Q(t,3.91,5.05)
    motes.position.copy(hero.position);motes.rotation.y=a*.34
    motes.material.opacity=.83*glare
    motes.visible=seeds.visible=glare>0
    specs.forEach(({theta,r,y,size},i)=>{
      const angle=theta+a*(.39+.5*r)
      tmp.position.set(r*cos(angle),y*.96+.16*sin(2*angle)+a*.05,r*sin(angle)).add(hero.position)
      tmp.scale.setScalar(size*glare)
      tmp.rotation.set(theta+a*2.4,1.47*angle,2*y+.53*a);tmp.updateMatrix()
      seeds.setMatrixAt(i,tmp.matrix)
    })
    seeds.instanceMatrix.needsUpdate=true
    rim.intensity=4.5*glare;glint.intensity=1.33*glare
    scene.fog=new T.FogExp2(0x632b16,.028+.46*(1-bloom))
    table.material.opacity=Q(t,4.17,4.97)
    const d=.19+1.11*unveil+.098*a
    const aim=hero.position.clone().add(vec(-.09*(1-drop),.012,0))
    aim.lerp(vec(0,1.29-.42*fold,0),Q(t,4.48,5.96))
    aim.lerp(vec(0,.84+.101,1.163),dive)
    const dist=mix(mix(d,7.18,Math.pow(bloom,1.4)*.45+.55*pouring)-.99*fold,1.477,dive**2)
    const el=(.012+.117*spin+.89*Q(t,3.83,5.87)-.677*fold)*(1-dive)
    const az=(-.115+.32*spin+.32*sin(pouring*pi)+.205*fold)*(1-dive)
    orbit(camera,aim,az,el,dist,-.16*(1-unveil)+.07*sin(a*1.76)*(1-pouring))
    root.visible=baseGroup.visible=t>3.45
    hero.visible=t<7.22
    const focal=mix(dist,dist-.86,fold*(1-dive))
    return {focus:focal,blur:mix(12,7,bloom),zoom:.117*(1-unveil)+.012*sin(bloom*pi)+.082*sin(pi*dive**2)}
  }}
}
