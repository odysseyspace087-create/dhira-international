import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {vec,mesh,texture,light,orbit,S,Q,clamp,mix,random,pi,sin,cos} from './common'
import {createVessel} from '../js/vessel'
import {createOcean} from '../js/ocean'
import {spreader,harbour} from '../js/shipping'
import {makeTruck} from './truck'

const burgundy=0x8c1426, wine=0x5d1725, gold=0xe0a032, iron=0x263844, lightSteel=0x83909a, alabaster=0xefe2cf
const roadY=.235, lane=-3.24

function construction(){
  const items=[]
  function add(g,c){
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    const tint=new T.Color(c)
    const colors=[]
    for(let i=0;i<g.attributes.position.count;i++)colors.push(tint.r,tint.g,tint.b)
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));items.push(g)
  }
  function box(c,x,y,z,w,h,d,rot=0,tilt=0){
    add(new T.BoxGeometry(w,h,d).rotateZ(rot).rotateX(tilt).translate(x,y,z),c)
  }
  function bar(c,x,y,z,x2,y2,z2,r){
    const a=vec(x,y,z),b=vec(x2,y2,z2),axis=b.clone().sub(a)
    const g=new T.CylinderGeometry(r,r,axis.length(),6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),axis.normalize()))
    a.lerp(b,.5);add(g.translate(a.x,a.y,a.z),c)
  }
  function finish(){
    const geom=mergeGeometries(items)
    const obj=new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.08}))
    obj.castShadow=obj.receiveShadow=true
    items.forEach(x=>x.dispose());items.length=0
    return obj
  }
  return {box,bar,finish,add}
}

function terminal(){
  const dock=new T.Group(),rand=random(4197)
  const {box,bar,finish,add}=construction()
  // Service road, kerb, broken lines and hazard markings run parallel to the quay.
  box(0xbfb6a2,0,-.211,-8.16,46,.418,13.3)
  box(0x565556,0,-.006,lane,46,.012,.81)
  for(let i=-36;i<=36;i++){
    box(0xf5dc98,i*.27,.0002,lane-.18,.136,.001,.005)
    box(iron,.42*i,-.11,-1.494,.16,.19,.047)
    box(0x222523,i*.245,.002,-1.548,.245,.023,.055)
    box(gold,i*.245,.003,-1.545,.123,.024,.059)
    box(0x71675c,.72*i,-.002,-2.13,.005,.002,1.06)
    if(i%2===0){
      bar(iron,.45*i,0,-1.69,.45*i,.051,-1.69,.021)
      box(gold,.45*i,.051,-1.69,.072,.014,.039)
    }
  }
  for(const z of [lane+.219,lane-.392,lane+.239])box(0xf3ca60,0,.0002,z,25,.0008,.005)
  for(const z of [-1.91,-5.17]){
    box(iron,0,.004,z,32,.007,.037)
    box(lightSteel,0,.01,z,32,.008,.019)
  }
  for(let i=-6;i<6;i++){
    const x=i*1.96+.12
    box(0xede3d6,x,.002,-2.41,1.81,.003,.013)
    box(0xede3d6,x-.91,.002,-2.635,.013,.003,.463)
    box(0xede3d6,x+.91,.002,-2.635,.013,.003,.463)
    for(let k=0;k<10;k++) box(0xd79830,x-.86+.07*k,.001,-3.88,.03,.003,.35)
    // Slender apron lamps with twin flood heads.
    if(Math.abs(x)>.8){
      bar(0x524742,x,0,-3.99,x,1.18,-3.99,.012)
      box(0x554b45,x,1.18,-3.99,.29,.018,.021)
      for(const s of [-1,1]){
        box(iron,x+.112*s,1.182,-3.99,.069,.046,.054)
        box(0xfff3c1,x+.112*s,1.172,-3.961,.059,.026,.007)
      }
    }
  }
  // Dockside transit shed with clerestory glazing, numbered doors and red awnings.
  for(let i=-11;i<=-2;i++){
    const x=.76*i-.29
    box(0xd6cabb,x,.748,-6.62,.758,1.485,2.4)
    box(0xd1c6b7,x,1.5,-6.62,.758,.044,2.54)
    box(0x912134,x,1.358,-5.387,.76,.084,.074)
    box(iron,x,1.118,-5.41,.715,.205,.038)
    for(let j=0;j<7;j++){
      box(0x4a686e,x+.1*(j-3),1.113,-5.386,.092,.178,.013)
      box(0xa89d8c,x+.1*(j-3),.5,-5.412,.006,.987,.019)
    }
    box(0x564439,x,.274,-5.36,.455,.544,.12)
    box(0x8d9695,x,.251,-5.29,.389,.47,.022)
    for(let j=1;j<9;j++)box(0x585452,x,.051*j,-5.274,.388,.004,.011)
    box(wine,x,.568,-5.279,.549,.044,.32)
    for(const s of [-1,1]){
      box(0x282728,x+.25*s,.093,-5.202,.035,.18,.035)
      box(gold,x+.25*s,.137,-5.2,.037,.057,.037)
    }
  }
  // Low clipped trees catch the light beside the warehouse.
  for(let i=0;i<13;i++){
    const x=-2.04-.516*i,z=-4.35,y=.3+rand()*.09
    bar(0x6c4e33,x,0,z,x,y,z,.018)
    for(let j=0;j<4;j++)add(new T.IcosahedronGeometry(.095+rand()*.047,1)
      .scale(.89,1.19,.79).translate(x+rand()*.147-.072,y+.067*(j-2),z+rand()*.122-.061),[0x4d693b,0x657944,0x648045,0x8a9847][j])
    box(0x766952,x,.036,z,.27,.072,.27)
    box(0x9d9356,x,.073,z,.257,.004,.257)
  }
  dock.add(finish())
  const palette=[0x944231,0xc9753c,0x234758,0x7e1b2b,0x567676,0xcba969,0xbfb4a6]
  // Batch container corrugations into a single instanced draw call.
  box(0xe4e2dc,0,0,0,.859,.208,.2)
  for(let k=-18;k<=18;k++)box(0xababab,k*.022,0,.1,.012,.182,.006)
  for(const s of [-1,1]){
    box(0xb3b2af,0,.101*s,.103,.86,.006,.005)
    box(0xadadad,.429*s,0,0,.007,.213,.206)
    for(const z of [-.078,-.015,.015,.078]) box(0xc9c8c4,.435*s,0,z,.008,.18,.008)
  }
  const crate=finish(),boxes=new T.InstancedMesh(crate.geometry,crate.material,600)
  let n=0
  for(let i=-11;i<=14;i++)for(let j=0;j<4;j++){
    const x=.92*i+.59,z=-4.47-j*1.02
    if(x<-.96 || (j===1 && i%4===0) || (x<=.9&&j===0))continue
    const h=1+Math.floor(5*rand())
    for(let k=0;k<h;k++){
      boxes.setMatrixAt(n,new T.Matrix4().makeTranslation(x,.11+k*.213,z))
      boxes.setColorAt(n++,new T.Color(palette[Math.floor(rand()*palette.length)]))
    }
  }
  boxes.count=n;boxes.receiveShadow=boxes.castShadow=true
  dock.add(boxes)
  const far=harbour()
  far.scale.setScalar(.74);far.position.z=-.77;dock.add(far)
  const label=texture(1536,164,(c,w,h)=>{
    c.fillStyle='#85172b';c.fillRect(0,0,w,h);c.fillStyle='#fff5da'
    c.textAlign='center';c.letterSpacing='13px';c.font='600 91px Manrope'
    c.fillText('DHIRA  INTERNATIONAL',w/2,114)
  })
  mesh(dock,new T.PlaneGeometry(2,.214),new T.MeshBasicMaterial({map:label}),-6.42,.812,-5.35)
  dock.position.y=roadY
  return dock
}

function crane(){
  const {box,bar,finish}=construction()
  for(const s of [-1,1]){
    const x=s*.86
    for(const z of [-1.91,-5.17]){
      const dz=z===-1.91?-1:1
      box(iron,x,.105,z,.19,.15,.466)
      for(let i=0;i<6;i++)bar(iron,x-.091,.059,z-.18+.072*i,x+.091,.059,z-.18+.072*i,.043)
      box(burgundy,x,1.547,z+dz*.43,.122,3.08,.163,0,dz*.286)
      box(gold,x,.255,z,.143,.22,.19)
      box(wine,x,2.945,z+.86*dz,.2,.23,.24)
    }
    box(burgundy,x,3.01,-1.87,.157,.17,9.1)
    box(0xe0cdab,x,3.13,-1.87,.134,.053,9.1)
    box(burgundy,x,3.977,-2.76,.11,2.01,.165,0,.08)
    box(burgundy,x,3.95,-3.6,.093,2.371,.141,0,.69)
    box(0xffcc66,x,4.969,-2.69,.144,.034,.182)
    for(const end of [-6.36,-5.72,.32,2.56])bar(iron,x,4.87,-2.71,x,3.161,end,.013)
    for(let i=0;i<30;i++){
      const z=-6.25+i*.3
      box(iron,x+s*.088,3.204,z,.009,.122,.009)
    }
    box(iron,x+s*.088,3.266,-1.875,.009,.008,8.99)
    box(alabaster,x,2.76,-5.37,.41,.436,.832)
    box(wine,x,2.976,-5.37,.43,.031,.866)
  }
  for(let z of [-6.32,-4.31,-2.74,2.64])box(burgundy,0,3.01,z,1.72,.155,.135)
  box(wine,0,4.825,-2.71,1.72,.112,.134)
  const obj=finish()
  obj.position.set(.31,roadY,0)
  return obj
}

export function freight(){
  const camera=new T.PerspectiveCamera(36,16/9,.008,520),scene=new T.Scene()
  const ocean=createOcean(),truck=makeTruck(),vessel=createVessel(),yard=terminal(),grip=spreader()
  const ship=vessel.root,cargo=vessel.cargo,gantry=crane()
  truck.cargo.removeFromParent()
  yard.add(truck.root,gantry,grip)
  gantry.position.y=0
  for(const x of [-8.8,5.5,11.8]){
    const other=gantry.clone();other.position.x=x;yard.add(other)
  }
  grip.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  // Shorten the cables at the moving crane carriage.
  const g=grip.geometry,pos=g.attributes.position,end=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>6)end.push(i)
  grip.frustumCulled=false
  const {box,finish}=construction()
  box(iron,0,2.92,0,1.73,.121,.356)
  box(gold,0,2.833,0,1.012,.064,.312)
  box(alabaster,.646,2.734,0,.28,.254,.404)
  box(iron,.646,2.761,0,.29,.112,.421)
  const carriage=finish();yard.add(carriage)
  const sun=light(scene,0xffe9cc,2.78,vec(-4,6,4),6,2048)
  light(scene,0xffe4bd,1.56,vec(2,3,-5))
  scene.add(new T.HemisphereLight(0xe4f2ff,0xe5c2ae,1.39))
  scene.add(ship,ocean.root,yard)
  scene.background=texture(512,512,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#95bdd1');sky.addColorStop(.54,'#fff1d9');sky.addColorStop(1,'#fff0d7')
    c.fillStyle=sky;c.fillRect(0,0,w,h)
  })
  scene.fog=new T.FogExp2(0xffedda,.078)
  return {scene,camera,update(t){
    const age=Math.max(0,t-8.75)
    const reveal=1-Math.exp(-2.47*(age-.083*(1-Math.exp(-age/.083))))
    const travel=clamp(age/2.85,0,1)
    const truckX=.31-4.22*(1-travel)**1.43
    truck.root.position.set(truckX,0,lane)
    truck.update(truckX)
    const catchUp=Q(t,10.62,11.62),lift=Q(t,11.62,12.97),over=Q(t,12.32,14.43)
    const land=Q(t,13.65,14.95),release=Q(t,14.97,15.78)
    const depart=Q(t,14.97,17.42),sail=Q(t,15.53,18.07),high=Q(t,16.41,18.92)
    const cap=vec(truckX,roadY+.220,lane)
    cap.y=mix(cap.y,2.25,lift)-.664*land
    cap.z=mix(lane,vessel.landing.z,over)
    cargo.position.copy(cap)
    grip.position.copy(cap)
    grip.position.y+=.1075-roadY+1.99*(1-catchUp)+.934*release
    carriage.position.set(.31,0,cap.z)
    grip.position.x=.31
    for(const j of end)pos.setY(j,2.83-grip.position.y)
    pos.needsUpdate=true
    yard.position.z=-3.6*depart-46*sail
    yard.position.x=-2.6*depart-21*sail
    yard.visible=t<18.25
    ship.rotation.x=.019*sin(age*2.45)*depart
    ship.rotation.z=.008*sin(age*1.52)*depart
    ship.position.y=.018*sin(age*2.7)*depart
    ocean.update(age*1.6,depart)
    const shift=Q(t,10.28,12.42),unlock=Q(t,14.28,16.22)
    const wide=Q(t,11.33,12.97),close=Q(t,12.95,14.46)
    const aim=cap.clone()
    aim.add(vec(.136*reveal*(1-shift),.019*(1-reveal)-.046*reveal*(1-shift),.1*(1-reveal)))
    aim.y-=.185*wide*(1-close)
    aim.lerp(vec(.24,.774-.64*high,0),unlock)
    const el=.267*reveal+.43*shift-.266*Q(t,12.48,13.38)-.292*close+.238*unlock+1.165*high
    let az=.97*Q(t,8.73,10.59)-.995*Q(t,10.48,12.91)+.419*Q(t,13.32,15.05)+.42*unlock+.69*high
    const roll=-.046*sin(pi*shift)+.052*sin(pi*over)-.016*sin(pi*unlock)
    let dist=.476*(1.572/.476)**reveal
    dist*=2.17**wide*.43**close*7.39**Q(t,14.39,16.54)
    dist*=1.72**Q(t,16.31,18.03)*3.46**(Q(t,17.43,18.97)**1.33)
    orbit(camera,aim,az,el,dist,roll)
    const width=mix(mix(1.5,4.63,wide),6.57,unlock)
    Object.assign(sun.shadow.camera,{left:-width,right:width,top:width,bottom:-width})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias=.0017+.003*unlock
    sun.target.position.copy(aim)
    sun.position.copy(aim).add(vec(-4,6,4))
    scene.fog.density=.121-.065*wide-.045*unlock
    return {focus:dist-.075*(1-unlock),blur:mix(11,3.3,unlock),zoom:.052*(1-reveal)*S(age,0,.138)+.008*sin(pi*unlock)+.049*Q(t,17.96,19.3)}
  }}
}
