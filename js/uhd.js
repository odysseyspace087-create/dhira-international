import {media} from './media'

// Download only the matching orientation after the Full HD scroll track is
// available. Keep a single compressed copy, not hundreds of decoded frames.
async function download(url,signal){
  const chunks=[]
  let offset=0,total
  for(let attempt=0;attempt<4&&!signal.aborted;attempt++){
    const controller=new AbortController()
    const cancel=()=>controller.abort()
    signal.addEventListener('abort',cancel,{once:true})
    let timer
    const watch=()=>{
      clearTimeout(timer)
      timer=setTimeout(cancel,10000)
    }
    try{
      watch()
      const response=await fetch(url,{signal:controller.signal,priority:'low',
        headers:offset?{Range:'bytes='+offset+'-'}:undefined})
      if(response.status===200){
        chunks.length=offset=0
        total=Number(response.headers.get('content-length'))
      }else if(response.status!==206||response.headers.get('content-range')!=='bytes '+offset+'-'+(total-1)+'/'+total){
        cancel()
        return
      }
      const reader=response.body.getReader()
      for(;;){
        watch()
        const {done,value}=await reader.read()
        if(done)break
        chunks.push(value)
        offset+=value.length
      }
      if(!total||offset===total)return new Blob(chunks,{type:'video/mp4'})
    }catch{
      if(signal.aborted)return
    }finally{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
    }
  }
}

// The browser can decode a 4K frame at rest without chasing every wheel
// event in 4K. Guided playback uses this same downloaded file as its clock.
export function preloadUHD(video,variant,finished,failed){
  const url=media('journey-'+variant+'-2160.mp4')
  if(!url||navigator.connection?.saveData)return
  const controller=new AbortController()
  const {signal}=controller
  const clip=document.createElement('video')
  clip.className='film-uhd'
  clip.hidden=true
  clip.muted=true
  clip.playsInline=true
  clip.preload='auto'
  clip.setAttribute('aria-hidden','true')
  let blob,timer,ready=false,settled=false
  function moving(){
    clearTimeout(timer)
    settled=false
    if(clip.paused)clip.hidden=true
  }
  function show(){
    if(!settled||!ready||!clip.paused||clip.seeking||video.seeking||!video.paused||document.hidden)return
    if(Math.abs(clip.currentTime-video.currentTime)<.015)clip.hidden=false
    else clip.currentTime=video.currentTime
  }
  function schedule(){
    if(!blob||!clip.paused)return
    moving()
    // A completed transfer should never start a second decoder mid-scroll.
    timer=setTimeout(()=>{
      if(signal.aborted||document.hidden||!video.paused||video.seeking)return
      settled=true
      if(!clip.hasAttribute('src'))clip.src=blob
      else show()
    },220)
  }
  function dispose(){
    controller.abort()
    clearTimeout(timer)
    clip.pause()
    clip.removeAttribute('src')
    clip.load()
    clip.remove()
    if(blob)URL.revokeObjectURL(blob)
    ready=false
  }
  async function start(){
    const data=await download(url,signal)
    if(!data||signal.aborted)return
    video.parentElement.querySelector('.film-pins').before(clip)
    clip.addEventListener('loadeddata',()=>{
      if(Math.min(clip.videoWidth,clip.videoHeight)!==2160||Math.abs(clip.duration-24)>.05)return dispose()
      ready=true
      show()
    },{once:true,signal})
    clip.addEventListener('seeked',show,{signal})
    clip.addEventListener('ended',finished,{signal})
    clip.addEventListener('error',()=>{failed(clip);dispose()},{signal})
    video.addEventListener('seeking',moving,{signal})
    video.addEventListener('play',moving,{signal})
    video.addEventListener('seeked',schedule,{signal})
    video.addEventListener('pause',schedule,{signal})
    document.addEventListener('visibilitychange',()=>document.hidden?moving():schedule(),{signal})
    blob=URL.createObjectURL(data)
    schedule()
  }
  start().catch(dispose)
  return {
    dispose,
    moving,
    player(){
      if(!ready||clip.hidden||clip.seeking||Math.abs(clip.currentTime-video.currentTime)>.04)return video
      clearTimeout(timer)
      settled=false
      return clip
    }
  }
}
