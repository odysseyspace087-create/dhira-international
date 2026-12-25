import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createVessel } from './vessel'
import { createOcean } from './ocean'

const {smoothstep:ease,lerp:mix}=T.MathUtils
const v=(x,y,z)=>new T.Vector3(x,y,z)
function blocks() {
  const geometry=[]
  function box(color,x,y,z,w,h,d,angle=0) {
    const geo=new T.BoxGeometry(w,h,d)
    geo.rotateZ(angle);geo.translate(x,y,z)
    const tint=new T.Color(color), colors=[]
    for(let i=0;i<24;i++)colors.push(tint.r,tint.g,tint.b)
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.push(geo)
  }
  function finish(){
    const geo=mergeGeometries(geometry)
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.76}))
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  return {box,finish}
}

// A four-point spreader stays aligned with the corner castings. After landing
// it travels upwards independently, before the ship starts to leave the quay.
function spreader(){
  const {box,finish}=blocks()
  const yellow=0xe39421, steel=0x333939
  box(steel,0,.014,0,.78,.023,.14)
  for(const z of [-1,1]){
    box(yellow,0,.048,z*.073,.858,.049,.026)
    box(steel,0,.068,z*.086,.68,.004,.003)
    for(let i=-8;i<=8;i++)box(steel,i*.044,.042,z*.087,.017,.032,.002,-.48)
  }
  for(const x of [-1,1]){
    box(yellow,.407*x,.042,0,.052,.07,.212)
    box(steel,.403*x,.081,0,.085,.018,.168)
    for(const z of [-1,1]){
      box(steel,.393*x,.109,.068*z,.04,.045,.034)
      box(0x393330,.393*x,4.11,.068*z,.005,8,.005)
      box(0x1a1818,.407*x,.011,.087*z,.033,.022,.03)
    }
  }
  box(yellow,0,.086,0,.235,.036,.125)
  return finish()
}

function harbour() {
  const {box,finish}=blocks()
  const steel=0x593c33,white=0xe4dbcc,red=0xab4a29
  box(0x63574b,2,.09,-15,52,.45,8)
  const crates=[0x8a4440,0x7f8d90,0x47616b,0xc29c70,0x784338]
  for(let i=0;i<53;i++)for(let j=0;j<(3+i%4);j++)box(crates[(i*3+j+Math.floor(i/7))%5],i*.94-21,.44+.245*j,-11.6,.91,.234,.38)
  for(const x of [-16,-11,-5,0,6,11,17,24]){
    for(const s of [-1,1]){
      box(steel,x+s*.67,2.1,-11.8,.13,3.85,.2,s*.094)
      box(red,x+s*.3,4.67,-11.8,.09,1.67,.15,-s*.044)
      box(red,x+s*2.1,4.73,-11.8,4.2,.044,.043,-s*.36)
    }
    box(red,x,3.94,-11.8,7.8,.19,.29)
    box(white,x-1.45,3.7,-11.8,.52,.42,.55)
    box(white,x,5.5,-11.8,.84,.12,.38)
    for(let i=-2;i<=2;i++)box(steel,x+2.04+i*.04,3.1,-11.8,.01,1.52,.012)
  }
  const dock=finish()
  dock.castShadow=dock.receiveShadow=false
  return dock
}

export function shippingScene(){
  const camera=new T.PerspectiveCamera(38,1,.03,200)
  const scene=new T.Scene()
  const {root:ship,cargo,landing}=createVessel()
  const ocean=createOcean(),crane=spreader(),dock=harbour()
  scene.background=new T.Color(0xfbf2e2)
  scene.fog=new T.FogExp2(0xfff4df,.048)
  ship.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
  scene.add(ship,ocean.root,crane,dock)
  const sun=new T.DirectionalLight(0xfff5da,2.22)
  sun.position.set(-4,7,4)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{near:.4,far:19,left:-5,right:5,top:5,bottom:-5})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.0002;sun.shadow.normalBias=.006
  const back=new T.DirectionalLight(0xffdab1,1.06)
  back.position.set(-3,4,-7)
  scene.add(sun,back,new T.HemisphereLight(0xe2efff,0xbebab2,1.53))
  const aim=new T.Vector3()
  const initial=v(landing.x,landing.y+1.24,landing.z)
  return {scene,camera,update(p){
    const land=ease(p,.48,.57)
    const release=ease(p,.57,.624)
    const out=ease(p,.474,.692)
    const sailing=ease(p,.602,.735)
    const high=ease(p,.714,.844)
    const motion=ease(p,.608,.846)
    // Camera tracks the freely suspended container, then widens to the ship.
    cargo.position.copy(landing)
    cargo.position.y=initial.y-1.24*land
    cargo.position.x+=.048*Math.sin(land*6.28)*(1-land)
    crane.position.copy(cargo.position)
    crane.position.y+=.1075+4.8*release
    crane.visible=release<1
    ship.rotation.z=.007*Math.sin(16*motion)*sailing
    ship.rotation.x=.012*Math.sin(13*motion+.3)*sailing
    ship.position.y=.012*Math.sin(13*motion)*sailing
    dock.position.x=-13*motion
    dock.position.z=-36*motion
    scene.fog.density=mix(.064,.011,out)
    ocean.update(10*ease(p,.46,.875),sailing)
    // The lens pulls back on an exponential curve so apparent size changes
    // continuously across the transition from one container to the full vessel.
    const lock=ease(p,.515,.65)
    aim.copy(cargo.position).lerp(v(0,.76,0),lock)
    aim.y-=.22*high
    const dist=1.87*Math.pow(10.14,out)*(1+high*.19)
    const yaw=mix(.24,.68,out)+motion*.33
    const pitch=mix(.17,.35,land)+.09*out+.72*high
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    camera.position.multiplyScalar(dist).add(aim)
    aim.x+=.52*out
    camera.lookAt(aim)
  }}
}
