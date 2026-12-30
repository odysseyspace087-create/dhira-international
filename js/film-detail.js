import {media} from './media'

// Keep the scroll decoder independent. Only after motion stops, fetch the
// nearest keyframe and up to five dependent samples from the larger file.
const indexes=new Map()
async function refine(name,frame,canvas,signal){
  const index=media(name+'.json')
  if(!index)return
  let info=indexes.get(index)
  if(!info){
    const response=await fetch(index,{signal,priority:'low'})
    if(!response.ok)return
    info=await response.json()
    indexes.set(index,info)
  }
  const {offsets,codec,description}=info
  const first=frame-frame%6,start=offsets[first],end=offsets[frame+1]
  const response=await fetch(media(name+'.mp4'),{
    signal,priority:'low',headers:{Range:'bytes='+start+'-'+(end-1)}
  })
  if(response.status!==206||!response.headers.get('Content-Range')?.startsWith('bytes '+start+'-'+(end-1)+'/')){
    await response.body?.cancel()
    return
  }
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(signal.aborted||bytes.length!==end-start)return
  const decoder=new VideoDecoder({
    error:()=>{}, // A missing decoder leaves the original video visible.
    output:picture=>{
      try{
        if(signal.aborted||picture.timestamp!==frame)return
        if(canvas.width!==picture.displayWidth)canvas.width=picture.displayWidth
        if(canvas.height!==picture.displayHeight)canvas.height=picture.displayHeight
        canvas.getContext('2d',{alpha:false}).drawImage(picture,0,0)
        canvas.hidden=false
      }finally{picture.close()}
    }
  })
  try{
    decoder.configure({codec,description:Uint8Array.from(atob(description),s=>s.charCodeAt(0))})
    for(let i=first;i<=frame;i++){
      decoder.decode(new EncodedVideoChunk({type:i===first?'key':'delta',timestamp:i,
        data:bytes.subarray(offsets[i]-start,offsets[i+1]-start)}))
    }
    await decoder.flush()
  }finally{if(decoder.state!=='closed')decoder.close()}
}

export function enhanceStillFrames(video){
  if(navigator.connection?.saveData)return
  const cover=new Image()
  cover.alt=''
  cover.hidden=true
  cover.className='film-detail'
  video.after(cover)
  const canvas=document.createElement('canvas')
  canvas.className='film-detail'
  canvas.setAttribute('aria-hidden','true')
  canvas.hidden=true
  video.after(canvas)
  let timer,request
  function clear(){
    clearTimeout(timer)
    request?.abort()
    request=null
    if(!canvas.hidden)canvas.hidden=true
    if(!cover.hidden)cover.hidden=true
  }
  function schedule(){
    clear()
    if(video.seeking||!video.paused||document.hidden)return
    if(video.currentTime<.03){
      if(video.poster&&video.videoWidth&&Math.min(video.videoWidth,video.videoHeight)===720){
        if(cover.src!==video.poster)cover.src=video.poster
        cover.hidden=false
      }
      return
    }
    if(!window.VideoDecoder||!window.EncodedVideoChunk)return
    timer=setTimeout(()=>{
      if(video.seeking||!video.paused||video.readyState<2||document.hidden||video.parentElement.querySelector('.map-still'))return
      const pixels=Math.max(innerWidth,innerHeight)*devicePixelRatio
      const current=Math.min(video.videoWidth,video.videoHeight)
      const quality=pixels>=2400&&!(navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4)?2160:1080
      if(current<720||current>=quality||pixels<1400)return
      const box=video.getBoundingClientRect()
      if(box.bottom<=0||box.top>=innerHeight)return
      const name='journey-'+(video.videoWidth>video.videoHeight?'wide':'portrait')+'-'+quality
      const frame=Math.min(719,Math.floor(video.currentTime*30+.001))
      request=new AbortController()
      refine(name,frame,canvas,request.signal).catch(()=>{})
    },550)
  }
  // Release the large backing store when the sticky film leaves the screen.
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting){
        clear()
        if(canvas.width)canvas.width=0
      }
    }).observe(video.closest('.stage'))
  }
  for(const event of ['seeking','play','emptied','error'])video.addEventListener(event,clear)
  for(const event of ['loadeddata','seeked','pause'])video.addEventListener(event,schedule)
  document.addEventListener('visibilitychange',()=>document.hidden?clear():schedule())
}
