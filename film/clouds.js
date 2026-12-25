// A cloud bank painted from seeded multiscale noise. All the shading work
// happens once, so frame capture only needs a few filtered source images.
const clamp=x=>Math.min(1,Math.max(0,x))
function smooth(x,a,b){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
function bank(seed,solid){
  const w=solid?1024:832,h=solid?640:624
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const g=c.getContext('2d'),picture=g.createImageData(w,h)
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const noise=Float32Array.from({length:256*256},rand)
  function cloud(x,y){
    const a=x|0,b=y|0,i=a&255,j=(a+1)&255,k=(b&255)<<8,l=((b+1)&255)<<8
    const u=smooth(x-a,0,1),v=smooth(y-b,0,1)
    return (1-v)*((1-u)*noise[i+k]+u*noise[j+k])+v*((1-u)*noise[i+l]+u*noise[j+l])
  }
  const field=new Float32Array(w*h)
  for(let y=0,n=0;y<h;y++)for(let x=0;x<w;x++,n++){
    const a=x/w-.5,b=y/h-.5
    const f=cloud(10+a*5,8+b*4),z=cloud(6.2-a*6,6.8+b*5)
    let u=57+a*6.1+b*2.9+.73*f,v=81+b*4.61-a*2.61+.71*z
    let density=.43*f+.22*z,amp=.57
    for(let j=0;j<7;j++){
      const q=cloud(u,v)
      density+=amp*(1-Math.abs(q-.68)*1.65)
      const sx=u
      u=1.81*u-.96*v+141
      v=.96*sx+1.81*v+177
      amp*=.57
    }
    field[n]=density-(solid?0:3.6*a*a+3.8*b*b)
  }
  for(let y=0,n=0;y<h;y++)for(let x=0;x<w;x++,n++){
    const height=field[n]
    // Sample toward the sun to shade the leeward faces of the billows.
    let shade=0
    for(let r=2;r<=64;r*=2){
      const p=Math.max(0,x-r)+w*Math.max(0,y-Math.round(r*.69))
      shade+=Math.max(0,field[p]-height-r*.0017)
    }
    const edge=Math.min(x/w,y/h,1-x/w,1-y/h)
    const opacity=solid?1:smooth(height,.35,.958)*smooth(edge,0,.14)
    const light=clamp(.52+.36*(height-.89)+.15*(1-x/w-y/h)-.42*shade)
    const silver=solid?0:16*(1-smooth(height,.44,.79))
    const grain=rand()*2-1
    const offset=4*n
    picture.data[offset]=171+107*light+silver+grain
    picture.data[offset+1]=190+78*light+silver*.86+grain
    picture.data[offset+2]=203+45*light+silver*.5+grain
    picture.data[offset+3]=255*opacity
  }
  g.putImageData(picture,0,0)
  return c
}

export function makeClouds(){
  const deck=bank(1107,true),a=bank(913,false),b=bank(567,false)
  return (ctx,t,width,height)=>{
    if(t<=0||t>=1)return
    ctx.save()
    ctx.globalCompositeOperation='source-over'
    ctx.imageSmoothingEnabled=true
    function layer(src,x,y,size,rotation,alpha){
      if(alpha<=0)return
      const w=width*size,h=w*src.height/src.width
      ctx.save()
      ctx.globalAlpha=clamp(alpha)
      ctx.translate(x*width,y*height)
      ctx.rotate(rotation)
      ctx.drawImage(src,-w/2,-h/2,w,h)
      ctx.restore()
    }
    const approach=smooth(t,0,.54),depart=smooth(t,.455,1)
    const cover=smooth(t,.26,.476)*(1-smooth(t,.525,.721))
    const air=smooth(t,0,.42)*(1-smooth(t,.62,1))
    const zoom=Math.exp((.5-t)*1.33)
    // The full deck completely covers the sea/map cut, even between frames.
    layer(deck,.5+(t-.5)*.38,.5-(t-.5)*.26,1.23+.86*(1-t),.24*(.5-t),cover)
    layer(a,.035+.22*approach-.45*depart,.59+.27*depart,.97*zoom+.19,-.26*t,air)
    layer(b,1.02-.29*approach+.47*depart,.28-.19*depart,1.16*zoom+.14,.18*(1-t),air)
    layer(a,.21+.42*t,.97+.38*depart,.91*zoom+.12,.25-t*.52,air*.8)
    layer(b,.28+.29*t,-.14+.28*approach-.44*depart,.83*zoom,.41-t*.09,air*.67)
    // Nearer, softer wisps race past the lens as the camera breaks through.
    const fast=smooth(t,.12,.51)*(1-smooth(t,.52,.92))
    layer(a,.91-.9*t,.54+.28*(.5-t),1.68*zoom,-.43*t,.46*fast)
    const sun=ctx.createRadialGradient(.29*width,.22*height,0,.29*width,.22*height,.7*width)
    sun.addColorStop(0,'#fff5d8');sun.addColorStop(1,'#fffdf200')
    ctx.fillStyle=sun
    ctx.globalAlpha=fast*.57
    ctx.fillRect(0,0,width,height)
    ctx.restore()
  }
}
