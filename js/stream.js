// Keep a paused film from holding an open-ended HTTP range. Each request
// finishes independently and the browser can reuse it on the next visit.
export function startStream(video,stream,duration,onBuffer,onFailure,loader){
  if(!stream||!window.MediaSource)return
  const type='video/mp4; codecs="'+stream.codec+'"'
  if(!MediaSource.isTypeSupported(type))return
  const {seconds,urls}=stream
  const source=new MediaSource()
  const controller=new AbortController()
  const {signal}=controller
  let buffer,pending=false,unavailable=-1
  const opening=new Map()

  // Bound a request that receives no response. Once headers arrive allow
  // the transfer to complete at the connection's own speed.
  async function download(index,retry=true){
    const request=new AbortController()
    const cancel=()=>request.abort()
    signal.addEventListener('abort',cancel,{once:true})
    const timeout=setTimeout(cancel,3500)
    try{
      const response=await fetch(urls[index],{signal:request.signal,priority:index===0?'high':'low'})
      clearTimeout(timeout)
      if(!response.ok)throw Error('Missing film segment')
      return await response.arrayBuffer()
    }catch(error){
      if(retry&&!signal.aborted&&request.signal.aborted)return download(index,false)
      throw error
    }finally{
      clearTimeout(timeout)
      signal.removeEventListener('abort',cancel)
    }
  }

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
      // A failed speculative fetch must not replace a working, buffered
      // film. Retry on demand as the playhead approaches that segment.
      if(i===unavailable&&i>first+1)return
      pending=true
      try{
        const data=await (opening.get(i)??download(i))
        opening.delete(i)
        if(!data)throw Error('Opening segment unavailable')
        if(!signal.aborted)buffer.appendBuffer(data)
        if(i===unavailable)unavailable=-1
      }catch{
        if(!signal.aborted){
          if(i===0||i<=Math.floor(video.currentTime/seconds)+1||loader.active)onFailure()
          else unavailable=i
        }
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
      // Queue the opening together so high RTT isn't paid once per part.
      // Keep append order independent of the order HTTP responses arrive.
      if(!document.hidden&&location.hash!=='#markets'&&window.dhiraCompact){
        let received=0
        for(let i=0;i<6;i++){
          const part=download(i).then(data=>{
            if(!signal.aborted&&loader.active)loader.progress(Math.min(.99,++received/6))
            return data
          }).catch(()=>null)
          opening.set(i,part)
        }
      }
      fill()
    }catch{onFailure()}
  },{once:true,signal})
  for(const event of ['seeking','timeupdate'])video.addEventListener(event,fill,{signal})
  document.addEventListener('visibilitychange',fill,{signal})
  video.src=URL.createObjectURL(source)
  return ()=>controller.abort()
}
