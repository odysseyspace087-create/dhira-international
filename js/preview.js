import {media} from './media'

// A small local copy covers a fast scroll beyond the downloaded timeline.
// Keep the main decoder and its pending network request intact during a fling.
export function preparePreview(video,variant,present,refresh){
  const url=media('preview-'+variant+'.mp4')
  if(!url||navigator.connection?.saveData)return
  const controller=new AbortController()
  const {signal}=controller
  let timer,clip,blob,ready=false,target=-1
  function dispose(){
    clearTimeout(timer)
    controller.abort()
    if(blob)URL.revokeObjectURL(blob)
    clip?.remove()
    clip=blob=null
    ready=false
    target=-1
  }
  function buffered(time){
    const ranges=video.buffered
    for(let i=0;i<ranges.length;i++){
      if(ranges.start(i)<=time&&ranges.end(i)>time)return true
    }
    return false
  }
  function paint(){
    if(target<0||!ready||clip.seeking)return
    if(Math.abs(clip.currentTime-target)>.01){
      clip.currentTime=target
      return
    }
    clip.hidden=false
    present(target)
  }
  async function load(){
    // On fast or cached connections, enough of the full-size film is
    // already here by the time this runs. Avoid an unnecessary request.
    if(signal.aborted||buffered(12)||document.hidden)return
    try{
      const response=await fetch(url,{signal})
      if(!response.ok)return
      const data=await response.blob()
      if(signal.aborted)return
      clip=document.createElement('video')
      clip.preload='auto'
      clip.muted=true
      clip.playsInline=true
      clip.hidden=true
      clip.className='film-preview'
      clip.setAttribute('aria-hidden','true')
      clip.addEventListener('loadeddata',()=>{ready=true;refresh()},{once:true,signal})
      clip.addEventListener('seeked',paint,{signal})
      clip.addEventListener('error',dispose,{once:true,signal})
      video.parentElement.querySelector('.film-pins').before(clip)
      blob=URL.createObjectURL(data)
      clip.src=blob
    }catch{dispose()}
  }
  video.addEventListener('loadeddata',()=>{timer=setTimeout(load,350)},{once:true,signal})
  return {
    get ready(){return ready},
    get active(){return target>=0},
    follow(seconds){
      if(!ready||buffered(seconds))return false
      target=(Math.floor(seconds*15)+.1)/15
      paint()
      return true
    },
    hide(){
      if(clip)clip.hidden=true
      target=-1
    },
    dispose
  }
}
