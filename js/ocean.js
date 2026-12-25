import * as T from 'three'

// A repeatable tile of wave slopes, swell height and turbulence. Store slopes
// separately so mipmapping can soften the distant water without shimmering.
function waveTile() {
  const size=256, count=size*size
  const channels=new Float32Array(count*4)
  let seed=13584
  function random(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/2147483648-1
  }
  for(let level=0;level<6;level++) {
    const n=4<<level, mask=n-1, freq=n/size
    const gradients=new Float32Array(n*n*2)
    for(let j=0;j<gradients.length;j+=2){
      const phase=random()*Math.PI
      gradients[j]=Math.cos(phase)
      gradients[j+1]=Math.sin(phase)
    }
    const magnitude=.92**level, height=.6**level
    for(let j=0;j<size;j++) {
      const y=j*freq|0, v=j*freq-y, b=v*v*(3-2*v), db=v*(6-6*v)
      const bottom=y*n, top=((y+1)&mask)*n
      for(let i=0;i<size;i++) {
        const x=i*freq|0, u=i*freq-x, a=u*u*(3-2*u), da=u*(6-6*u)
        const l=(bottom+x)*2,r=(bottom+((x+1)&mask))*2
        const h=(top+x)*2,k=(top+((x+1)&mask))*2
        const g=gradients
        const p=g[l]*u+g[l+1]*v,q=g[r]*(u-1)+g[r+1]*v
        const s=g[h]*u+g[h+1]*(v-1),t=g[k]*(u-1)+g[k+1]*(v-1)
        const low=p+(q-p)*a,high=s+(t-s)*a
        const du=(1-b)*((1-a)*g[l]+a*g[r]+(q-p)*da)+b*((1-a)*g[h]+a*g[k]+(t-s)*da)
        const dv=(1-b)*((1-a)*g[l+1]+a*g[r+1])+b*((1-a)*g[h+1]+a*g[k+1])+(high-low)*db
        const dest=(j*size+i)*4
        const wave=low+(high-low)*b
        channels[dest]+=du*magnitude*.3
        channels[dest+1]+=dv*magnitude*.3
        channels[dest+2]+=wave*height*1.1
        channels[dest+3]+=wave*magnitude*.76
      }
    }
  }
  const bytes=new Uint8ClampedArray(channels.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=127.5*(1+channels[i])
  const tile=new T.DataTexture(new Uint8Array(bytes.buffer),size,size)
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.magFilter=T.LinearFilter
  tile.minFilter=T.LinearMipmapLinearFilter
  tile.generateMipmaps=true
  tile.needsUpdate=true
  return tile
}

const vertexShader=/* glsl */`
  varying vec3 point;
  varying vec2 ocean;
  void main() {
    ocean=position.xz;
    vec4 world=modelMatrix*vec4(position,1.);
    point=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`

const fragmentShader=/* glsl */`
  uniform sampler2D waves;
  uniform float travel;
  uniform float speed;
  varying vec3 point;
  varying vec2 ocean;

  float saturate01(float a){ return clamp(a,0.,1.); }
  // Match the displacement hull at water level, including the tapered stern.
  float waterline(float x){
    float front=max(0.,(x-2.05)*.346);
    float back=max(0.,(-x-2.7)*.442);
    return max(0.,.819-.819*front*front*(.76+.24*front)-.68*back*back*back);
  }
  void main(){
    vec3 eye=cameraPosition-point;
    vec3 V=normalize(eye);
    float x=ocean.x,z=abs(ocean.y);
    float flow=travel*(.082+.43*speed);
    vec2 sea=ocean+vec2(flow,travel*.023);
    // Superpose longitudinal swells, angled wind chop and shorter capillary
    // waves. The three wavelengths move independently in the ship's frame.
    mat2 rotation=mat2(.82,-.572,.572,.82);
    vec4 broad=texture2D(waves,sea*vec2(.092,.145))-.5;
    vec4 chop=texture2D(waves,(rotation*sea)*vec2(.29,.51)+broad.ba*.036-vec2(0.,.014*travel))-.5;
    vec4 fine=texture2D(waves,sea*vec2(.55,1.3)+chop.rg*.027+vec2(0.,.023*travel))-.5;
    vec2 slope=broad.rg*vec2(.095,.21)+(chop.rg*rotation)*.215+fine.rg*vec2(.117,.18);
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
    float facing=saturate01(dot(N,V));
    float sparkle=1.-facing;
    float fresnel=sparkle*sparkle;
    vec3 seaColor=mix(vec3(.065,.295,.342),vec3(.146,.501,.515),
                      saturate01(.57+broad.b*.78+chop.b*.41+fine.a*.25));
    vec3 sky=mix(vec3(.49,.704,.752),vec3(.983,.926,.814),fresnel);
    vec3 water=mix(seaColor,sky,.032+fresnel*fresnel*.93);
    vec3 H=normalize(V+normalize(vec3(-.86,.51,-.8)));
    float sun=saturate01(dot(H,N));
    float glow=pow(sun,95.);
    float glint=pow(sun,1750.);
    water+=vec3(1.,.872,.639)*(.145*glow+.88*glint);

    // Ship contact, shadow offset away from the sun, and fragmented hull
    // reflections on the facing waves.
    float jitter=broad.a*.16+chop.a*.089+fine.a*.056;
    float side=z-waterline(x);
    float contact=x>4.94?length(vec2(x-4.94,z)):max(side,-4.94-x);
    float shade=abs(ocean.y-.39)-waterline(x-.45);
    float shadow=max(shade,abs(x-.45)-4.95);
    water*=.71+.29*smoothstep(-.25,.34,shadow+jitter);
    water*=.68+.32*smoothstep(.0,.24,contact+jitter*.23);
    float mirror=smoothstep(.55,.97,1.-max(contact,0.)+.2*broad.b+jitter*2.);
    water=mix(water,vec3(.20,.086,.072),mirror*.39);

    // Both shoulders throw off diverging crests. The disturbed band follows
    // the hull back to the transom and meets the aerated propeller wash.
    float aft=max(0.,4.91-x), stern=max(0.,-4.47-x);
    float q=contact+jitter*.85;
    float width=.075+speed*(.134+.126*smoothstep(2.,4.75,x));
    float hull=(1.-smoothstep(.0,width,max(0.,q)))*(1.-smoothstep(4.4,5.13,-x));
    float band=z-(.035+.19*aft+.53*smoothstep(0.,1.85,aft))+jitter*(.65+.1*aft);
    float spread=.13+aft*.041;
    float crest=1.-smoothstep(.0,spread,abs(band));
    float ribbon=(.84*crest+.46*(1.-smoothstep(0.,spread*.45,abs(band+.58*spread))))
                 *(1.-smoothstep(3.,14.,aft))*smoothstep(.04,1.2,aft);
    float bow=max(contact,0.)-.23*smoothstep(3.3,4.8,x)+jitter*.63;
    float breaker=(1.-smoothstep(.02,.15,abs(bow)))*smoothstep(2.2,4.4,x);
    float washWidth=.48+stern*.23;
    vec4 wash=texture2D(waves,vec2(x+flow,ocean.y)*vec2(.17,.65)+broad.rg*.072)-.5;
    float bubbles=.68*chop.a+.82*fine.a+.94*wash.a+.31*broad.a;
    float prop=(1.-smoothstep(washWidth*.16,washWidth,z+.41*jitter+.2*wash.a))
                *smoothstep(.0,.63,stern)*(1.-smoothstep(.95,12.,stern));
    float churn=saturate01(.90*prop+.83*ribbon+.75*breaker+.67*hull);
    float foam=smoothstep(.28,1.08,churn+bubbles*.91)*saturate01(churn*3.);
    float motion=smoothstep(.02,.9,speed);
    water=mix(water,vec3(.51,.807,.79),churn*.69*motion);
    water=mix(water,vec3(.986,1.,.965),foam*motion+.06*hull);

    float haze=smoothstep(23.,68.,length(eye));
    water=mix(water,vec3(.97,.927,.846),haze);
    gl_FragColor=sRGBTransferEOTF(vec4(water,1.));
    #include <colorspace_fragment>
  }
`

export function createOcean(){
  const uniforms={waves:{value:waveTile()},travel:{value:0},speed:{value:0}}
  const water=new T.Mesh(
    new T.PlaneGeometry(600,600).rotateX(-Math.PI/2),
    new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,toneMapped:false})
  )
  const root=new T.Group()
  root.add(water)
  function update(time,speed){
    uniforms.travel.value=time
    uniforms.speed.value=T.MathUtils.clamp(speed,0,1)
  }
  return {root,update}
}
