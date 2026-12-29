import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import catalogue from '../assets/catalogue.png'
import {clamp,mesh,pi,sin,cos,S,texture} from './common'

// The back pair lands first, then the two near the viewer. Each clear pouch
// is a sealed pillow with a printed band and a separate compartment.
const assortment=[
  ['CARDAMOM',-1,-1,1291,759,267,5.16],
  ['CUMIN',1,-1,1280,259,274,5.36],
  ['BLACK PEPPER',-1,1,252,772,268,5.59],
  ['TURMERIC',1,1,753,223,236,5.69]
]
function filmPrint(photo,name,x,y,span){
  return texture(768,864,(c,w,h)=>{
    c.fillStyle='#cfac72'
    c.fillRect(0,0,w,h)
    // Sample only the contents of the corresponding catalogue pile.
    c.drawImage(photo,x-span/2,y-span*.56,span,span*1.12,22,32,w-44,h-64)
    c.strokeStyle='#d4bb8a'
    c.lineWidth=6
    c.strokeRect(23,37,w-46,h-74)
    c.fillStyle='#510e1b'
    c.fillRect(18,h-224,w-36,139)
    c.fillStyle='#dfb968'
    c.fillRect(18,h-218,w-36,4)
    c.fillRect(18,h-95,w-36,4)
    c.fillStyle='#ffefcc'
    c.textAlign='center'
    c.font='bold 72px Georgia'
    c.letterSpacing='3px'
    c.fillText(name,w/2,h-132,w-124)
    for(const edge of [0,h-31]){
      for(let k=0;k<w;k+=7){
        c.fillStyle='#ffdda5'
        c.fillRect(k,edge,3,31)
        c.fillStyle='#8c6339'
        c.fillRect(k+4,edge,2,31)
      }
    }
  })
}
function pouch(photo,name,x,y,span,phase){
  const group=new T.Group()
  const face=new T.PlaneGeometry(.95,1.045,64,76)
  const p=face.attributes.position
  for(let i=0;i<p.count;i++){
    const u=2*face.attributes.uv.getX(i)-1,v=2*face.attributes.uv.getY(i)-1
    const edge=Math.max(Math.abs(u),Math.abs(v))
    const swell=Math.pow(Math.max(0,(1-u**6)*(1-v**4)),.43)
    const crimp=S(edge,.89,.98)
    const fold=.007*sin(44*u+5*v+phase)*sin(11*v+phase)+.005*cos(36*v-6*u)
    const z=.016+.17*swell+.005*sin(5*u+phase)*cos(8*v)+fold*(.13+.87*edge**3)
    p.setXYZ(i,p.getX(i)*(1-.035*cos(pi*v/2)),p.getY(i),z*(1-.92*crimp))
  }
  face.computeVertexNormals()
  const map=filmPrint(photo,name,x,y,span)
  const foil=new T.MeshPhysicalMaterial({map,roughness:.59,clearcoat:.38,clearcoatRoughness:.32,side:T.DoubleSide})
  const surface=mesh(group,face,foil)
  surface.rotation.x=-pi/2
  surface.castShadow=surface.receiveShadow=true
  const liner=mesh(group,new RoundedBoxGeometry(.91,.243,.993,3,.1),
    new T.MeshStandardMaterial({color:0xa47c4e,roughness:.64}),0,-.108,0)
  liner.castShadow=liner.receiveShadow=true
  return group
}
export async function spicePackets(root){
  const photo=new Image()
  photo.src=catalogue
  await photo.decode()
  const kraft=new T.MeshStandardMaterial({color:0xac7749,roughness:.91})
  const backing=new T.MeshStandardMaterial({color:0x59351e,roughness:1})
  for(const sign of [-1,1]){
    const divider=mesh(root,new T.BoxGeometry(.033,.87,2.24),kraft,.663*sign,1.185,0)
    const cross=mesh(root,new T.BoxGeometry(1.015,.87,.034),kraft,1.19*sign,1.185,0)
    const inset=mesh(root,new T.BoxGeometry(1.02,.49,2.235),backing,1.19*sign,1.005,0)
    for(const item of [divider,cross,inset])item.castShadow=item.receiveShadow=true
  }
  const packs=assortment.map(([name,side,row,x,y,span,at],i)=>{
    const item=pouch(photo,name,x,y,span,i*1.27)
    root.add(item)
    return {item,side,row,at}
  })
  return t=>{
    for(const {item,side,row,at} of packs){
      const travel=clamp((t-at+.92)/.92,0,1)
      const lift=1-travel**2
      const settling=clamp((t-at)/.18,0,1)
      const bounce=sin(pi*settling)*(1-settling)
      item.visible=t>at-.92
      item.position.set(side*(1.191+.53*lift),1.467+lift*6.6+.069*bounce,row*(.56+.46*lift))
      item.rotation.set((.44+.06*row)*lift+.041*bounce,side*row*.29*lift,-side*(.32*lift+.028*bounce),'YXZ')
    }
  }
}
