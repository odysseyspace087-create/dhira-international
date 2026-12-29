import * as T from 'three'
import {harvest} from './harvest'
import {stillLife} from './still-life'
import {freight} from './port'
import {makeAtlas} from './atlas'
import {makeClouds} from './clouds'
import {Q,S} from './common'

const vertexShader=`
  varying vec2 v;
  void main() {
    v=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
const fragmentShader=`
  uniform sampler2D frame;
  uniform sampler2D depth;
  uniform vec2 texel;
  uniform vec2 clip,lensCentre;
  uniform float focus,aperture,zoom,flare;
  varying vec2 v;
  float coc(vec2 uv){
    float z=texture2D(depth,uv).r;
    float d=clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
    return aperture*min(2.25,abs(1.-focus/d));
  }
  void main(){
    vec2 ray=v-lensCentre;
    vec3 middle=texture2D(frame,v).rgb;
    float distanceToFocus=coc(v);
    vec3 color=middle;
    if(distanceToFocus>.57 || abs(zoom)*length(ray)>.001){
      float sum=1.;
      float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec2 dir=vec2(cos(angle),sin(angle));
      mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
      for (int i=0;i<20;i++){
        dir=turn*dir;
        float a=(float(i)+.5)*.05;
        vec2 pt=v+dir*sqrt(a)*distanceToFocus*texel+ray*(a-.5)*zoom;
        vec3 c=texture2D(frame,pt).rgb;
        float w=1.+dot(c,c)*.34;
        color+=c*w;
        sum+=w;
      }
      color/=sum;
    }
    float falloff=dot(v-.5,v-.5);
    color*=1.048-.6*falloff;
    color=mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.06);
    color=max(color,vec3(0.));
    vec3 col=sRGBTransferOETF(vec4(color,1.)).rgb;
    col=.5+(col-.5)*1.045;
    col+=vec3(.004,.003,.016);
    col+=vec3(1.,.472,.122)*flare*pow(1.02-length(ray-vec2(.26,.3))*.9,2.);
    gl_FragColor=vec4(col,1.);
  }
`

export async function prepare(w,h,quality=4,background=false,endingOnly=false){
  const portrait=background&&w<h
  const output=document.createElement('canvas')
  output.width=w;output.height=h
  const ctx=output.getContext('2d',{alpha:false})
  const clouds=makeClouds()
  const atlas=makeAtlas(w,h,portrait)
  function finish(t,q){
    ctx.save()
    if(portrait)ctx.translate((w-h)/2,0)
    clouds(ctx,(t-18.27)/1.46,portrait?h:w,h)
    ctx.restore()
    return output.toDataURL('image/jpeg',q).slice(23)
  }
  if(endingOnly)return (t,q=.95)=>{
    atlas(ctx,t-19)
    return finish(t,q)
  }
  const r=new T.WebGLRenderer({powerPreference:'high-performance',antialias:false})
  r.setSize(w,h,false)
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
  const gl=r.getContext()
  console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))
  const rt=new T.WebGLRenderTarget(w,h,{samples:quality,depthTexture:new T.DepthTexture(w,h),colorSpace:T.SRGBColorSpace})
  const uniforms={frame:{value:rt.texture},depth:{value:rt.depthTexture},texel:{value:new T.Vector2(1/w,1/h)},
    clip:{value:new T.Vector2()},lensCentre:{value:new T.Vector2(.5,.5)},focus:{value:0},aperture:{value:0},zoom:{value:0},flare:{value:0}}
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthWrite:false,depthTest:false}))
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,.1,2)
  lens.position.z=1;screen.add(plane)
  const shots=[await stillLife(),await harvest(),freight()]
  function layer(ix,t,alpha){
    if(ix===3)return atlas(ctx,t-19)
    const shot=shots[ix],{camera,scene}=shot
    camera.aspect=w/h
    const p=shot.update(t)||{}
    let dx=0,dy=0
    if(w===h||background){
      const box=Q(t,3.94,5.37)*(1-Q(t,7.75,8.68))
      const truck=Q(t,8.82,9.79)*(1-Q(t,11.15,12.24))
      const ship=Q(t,14.6,15.95)*(1-Q(t,16.61,17.68))
      const match=Q(t,7.8,8.56)*(1-Q(t,8.83,9.58))
      camera.zoom=[.944,.708-.102*box-.116*match,.697-.09*truck-.041*ship-.105*match][ix]
      if(portrait){
        // Extend the set below the subject for phone captions.
        camera.zoom=ix===0?.424+.076*Q(t,.25,1.5):camera.zoom*w/h*.875
        dy=ix===0?.152:.167
      }else if(background){
        // An off-axis lens preserves straight verticals and the logo match.
        const aerial=Q(t,16.44,17.85)
        dx=ix===0?.18-.021*Q(t,.3,1.6):.166-.046*match-.026*truck-.014*ship
        dy=.005
        camera.zoom=ix===0?.881+.033*Q(t,.3,1.6):
          ix===1?.806-.054*box-.093*match:.865-.16*truck-.14*ship-.152*match+.10*aerial
      }
    }
    camera.updateProjectionMatrix()
    if(dx||dy){
      camera.projectionMatrix.elements[8]-=2*dx
      camera.projectionMatrix.elements[9]-=2*dy
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
    uniforms.lensCentre.value.set(.5+dx,.5+dy)
    r.setRenderTarget(rt);r.render(scene,camera)
    uniforms.clip.value.set(camera.near,camera.far)
    uniforms.focus.value=p.focus||1
    // Match the circle of confusion in both cuts. A smaller aperture keeps
    // the nearest details readable when the visitor pauses mid-scroll.
    uniforms.aperture.value=(p.blur||0)*Math.max(w,h)/1920*.60
    uniforms.zoom.value=(p.zoom||0)*.56
    uniforms.flare.value=ix===0?.085*Q(t,1.43,1.86):ix===1?.163*(1-S(t,2.41,4.58)):0
    r.setRenderTarget(null);r.render(screen,lens)
    ctx.globalAlpha=alpha
    ctx.drawImage(r.domElement,0,0)
    ctx.globalAlpha=1
  }
  return (t,q=.95,shutter=true)=>{
    // Integrate the faster moves over part of a shutter interval.
    const fast=(t>1.35&&t<2.29)||(t>4.16&&t<7.42)||(t>8&&t<10.74)||
      (t>11.1&&t<14.38)||(t>14.96&&t<16.1)||(t>16.9&&t<18.72)
    const passes=shutter&&fast?(t>4.19&&t<6.14?6:4):1
    for(let i=0;i<passes;i++){
      const time=t+((i+.5)/passes-.5)*.015
      if(time>=1.767&&time<=1.88){
        layer(0,time,1)
        layer(1,time,Q(time,1.767,1.88))
      }else if(time>=8.69&&time<=8.795){
        layer(1,Math.min(time,8.746),1)
        layer(2,Math.max(time,8.75),Q(time,8.69,8.795))
      }else{
        const ix=time<1.81?0:time<8.75?1:time<19?2:3
        layer(ix,time,1/(1+i))
      }
    }
    return finish(t,q)
  }
}
