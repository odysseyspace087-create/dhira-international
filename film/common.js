import * as T from 'three'

export const {lerp:mix,clamp,smoothstep:S,smootherstep:Q}=T.MathUtils
export const {PI:pi,sin,cos,exp,pow}=Math
export const vec=(x,y,z)=>new T.Vector3(x,y,z)
export const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export function texture(w,h,fn) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  fn(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export function orbit(cam,aim,az,el,d,roll=0){
  cam.position.set(sin(az)*cos(el),sin(el),cos(az)*cos(el))
  cam.position.multiplyScalar(d).add(aim)
  cam.lookAt(aim)
  if(roll)cam.rotateZ(roll)
}
export function mesh(parent,geo,mat,x=0,y=0,z=0){
  const obj=new T.Mesh(geo,mat)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export function light(scene,color,power,pos,size,res){
  const l=new T.DirectionalLight(color,power)
  l.position.copy(pos);scene.add(l,l.target)
  if(size){
    l.castShadow=true
    l.shadow.mapSize.set(res,res)
    Object.assign(l.shadow.camera,{near:.05,far:26,left:-size,right:size,top:size,bottom:-size})
    l.shadow.camera.updateProjectionMatrix()
    Object.assign(l.shadow,{normalBias:.002,bias:-.00012,radius:3,intensity:.82})
  }
  return l
}
export function vignetteTexture(inner,outer){
  return texture(512,512,(c,w,h)=>{
    const grad=c.createRadialGradient(270,200,0,270,200,360)
    grad.addColorStop(0,inner);grad.addColorStop(1,outer)
    c.fillStyle=grad;c.fillRect(0,0,w,h)
  })
}
