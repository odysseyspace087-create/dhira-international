// Keep a paused film from holding an open-ended HTTP range. Each request
// finishes independently and the browser can reuse it on the next visit.
export function startStream(video,stream,duration,onBuffer,onFailure){
  if(!stream||!window.MediaSource)return
  const type='video/mp4; codecs="'+stream.codec+'"'
  if(!MediaSource.isTypeSupported(type))return
  const {seconds,urls}=stream
  const source=new MediaSource()
  const controller=new AbortController()
  const {signal}=controller
  let buffer,pending=false

  // A jump goes straight to its keyframe group. Retain previously appended
  // groups for reverse scrubbing, but don't download the whole film at rest.
  async function fill(){
    if(!buffer||signal.aborted||pending||buffer.updating||document.hidden)return
    const first=Math.min(urls.length-1,Math.floor(video.currentTime/seconds))
    const ranges=buffer.buffered
    const end=Math.min(first+6,urls.length)
    for(let i=first;i<end;i++){
      const middle=(i+.5)*seconds
      let cached=false
      for(let j=0;j<ranges.length;j++){
        if(ranges.start(j)<=middle&&middle<ranges.end(j))cached=true
      }
      if(cached)continue
      pending=true
      try{
        const response=await fetch(urls[i],{signal})
        if(!response.ok)throw Error('Missing film segment')
        const data=await response.arrayBuffer()
        if(!signal.aborted)buffer.appendBuffer(data)
      }catch{
        if(!signal.aborted)onFailure()
      }finally{pending=false}
      return
    }
    if(end===urls.length&&source.readyState==='open')source.endOfStream()
  }
  source.addEventListener('sourceopen',()=>{
    try{
      buffer=source.addSourceBuffer(type)
      source.duration=duration
      buffer.addEventListener('error',onFailure,{signal})
      buffer.addEventListener('updateend',()=>{onBuffer();fill()},{signal})
      fill()
    }catch{onFailure()}
  },{once:true,signal})
  for(const event of ['seeking','timeupdate'])video.addEventListener(event,fill,{signal})
  document.addEventListener('visibilitychange',fill,{signal})
  video.src=URL.createObjectURL(source)
  return ()=>controller.abort()
}
