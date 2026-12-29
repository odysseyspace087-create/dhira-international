import * as T from 'three'
import artwork from '../assets/spices-on-slate.png'
import {Q,S,vec,orbit,mesh,sin,cos} from './common'

// Centre line and radius of the dried chilli, measured on the square plate.
// Keep the contact points fixed while the camera moves across the relief.
const chilli=[
  [196,181,7],[160,183,9],[134,216,10],[133,264,11],[153,322,13],
  [183,364,21],[212,394,38],[246,439,69],[311,492,81],[403,549,87],
  [508,606,83],[611,665,83],[716,711,71],[818,746,58],[924,786,49],
  [999,838,30],[1063,900,18],[1093,947,11],[1106,1000,4]
]
const pods=[[252,712,69,31,1.09],[355,761,68,29,-.28],[284,843,75,28,-.28]]
const pepper=[[551,839,25],[654,874,24],[506,908,24],[593,921,23],[555,978,23]]

function relief(x,y){
  let z=0
  for(let i=1;i<chilli.length;i++){
    const [ax,ay,ar]=chilli[i-1],[bx,by,br]=chilli[i]
    const dx=bx-ax,dy=by-ay
    const f=T.MathUtils.clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1)
    const r=ar+(br-ar)*f
    const d=(x-ax-f*dx)**2+(y-ay-f*dy)**2
    if(d<r*r)z=Math.max(z,Math.sqrt(r*r-d)*(.89+.025*sin(.14*x+.08*y)+.023*sin(.17*y)))
  }
  for(const [px,py,a,b,angle] of pods){
    const dx=x-px,dy=y-py
    const u=(dx*cos(angle)+dy*sin(angle))/a,v=(dy*cos(angle)-dx*sin(angle))/b
    if(u*u+v*v<1)z=Math.max(z,b*Math.sqrt(1-u*u-v*v)*(1+.04*cos(15*v)))
  }
  for(const [px,py,r] of pepper){
    const h=r*r-(x-px)**2-(y-py)**2
    if(h>0)z=Math.max(z,Math.sqrt(h))
  }
  return z/627
}

export async function stillLife(){
  const map=await new T.TextureLoader().loadAsync(artwork)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,16/9,.01,10)
  scene.background=new T.Color(0x120e0c)
  const slate=new T.PlaneGeometry(3.6,3.6,512,512)
  const p=slate.attributes.position,tone=[]
  const margin=v=>Math.abs(v)<.83?v:Math.sign(v)*(.83+.17*Math.tanh((Math.abs(v)-.83)/.17))
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    if(Math.abs(x)<.85&&Math.abs(y)<.85)p.setZ(i,relief(627*(1+x),627*(1-y)))
    // Carry the raking light out past the safe frame. The unlit sides
    // roll into the same dark stone on tall and ultra-wide displays.
    slate.attributes.uv.setXY(i,.5+.5*margin(x),.5+.5*margin(y))
    const fade=S(Math.hypot(x-.045,y*.91),.76,1.61)
    tone.push(fade)
  }
  slate.computeVertexNormals()
  slate.setAttribute('edge',new T.Float32BufferAttribute(tone,1))
  const material=new T.ShaderMaterial({
    uniforms:{plate:{value:map},stone:{value:scene.background}},
    vertexShader:`
      attribute float edge;
      varying float fade;
      varying vec2 tex;
      varying vec3 N,V;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        V=-view.xyz;
        N=normalMatrix*normal;
        fade=edge;
        tex=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform vec3 stone;
      varying float fade;
      varying vec2 tex;
      varying vec3 N,V;
      void main(){
        float edge=smoothstep(.425,.499,max(abs(tex.x-.5),abs(tex.y-.5)));
        vec3 color=texture2D(plate,tex,4.*edge).rgb;
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        color*=1.+edge*(grain-.5)*.25;
        vec3 halfVector=normalize(normalize(vec3(.53,.8,.35))+normalize(V));
        float sheen=pow(max(dot(normalize(N),halfVector),0.),34.);
        color+=vec3(1.,.8,.61)*sheen*min(.14,color.r*.38);
        gl_FragColor=vec4(mix(color,stone,fade),1.);
        #include <colorspace_fragment>
      }`
  })
  mesh(scene,slate,material)
  return {scene,camera,update(t){
    const push=Q(t,1.02,2.27),glide=Q(t,0,1.8)
    const d=2.59*Math.exp(-.108*t-3.18*push)
    const aim=vec(-.018-.014*glide,.042-.096*glide,.061+.054*glide)
    orbit(camera,aim,.085-.14*glide,-.10+.118*glide,d,.028+.052*glide-.097*push)
    return {focus:d,blur:25,zoom:.135*sin(Math.PI*push)}
  }}
}
