// Split a single opening response on complete keyframe groups. Only keep
// the bytes of the fragment we are currently filling in application memory.
async function* readOpening(response,sizes,progress){
  const reader=response.body.getReader()
  const total=sizes.reduce((sum,size)=>sum+size,0)
  let chunk,received=0
  try{
    for(const size of sizes){
      const part=new Uint8Array(size)
      for(let offset=0;offset<size;){
        if(!chunk?.length){
          const {value,done}=await reader.read()
          if(done)throw Error('Incomplete film opening')
          chunk=value
          received+=value.length
          progress(received/total)
        }
        const count=Math.min(chunk.length,size-offset)
        part.set(chunk.subarray(0,count),offset)
        offset+=count
        chunk=chunk.subarray(count)
      }
      yield part
    }
  }finally{reader.releaseLock()}
}

// Bound each request and let the HTTP cache reuse completed responses.
export function startStream(video,stream,duration,onBuffer,onFailure,loader){
  if(!stream||!window.MediaSource||!window.ReadableStream)return
  const type='video/mp4; codecs="'+stream.codec+'"'
  if(!MediaSource.isTypeSupported(type))return
  const {seconds,sizes,urls}=stream
  const source=new MediaSource()
  const controller=new AbortController()
  const {signal}=controller
  const count=urls.length+sizes.length-1
  let buffer,pending=false,unavailable=-1,opening,loaded=0

  async function download(index,retry=true){
    const request=new AbortController()
    const cancel=()=>request.abort()
    signal.addEventListener('abort',cancel,{once:true})
    const timeout=setTimeout(cancel,3500)
    try{
      const response=await fetch(urls[index],{signal:request.signal,priority:index?'low':'high'})
      clearTimeout(timeout)
      if(!response.ok)throw Error('Missing film segment')
      if(!index)return response
      return await response.arrayBuffer()
    }catch(error){
      if(retry&&!signal.aborted&&request.signal.aborted)return download(index,false)
      throw error
    }finally{
      clearTimeout(timeout)
      if(index)signal.removeEventListener('abort',cancel)
    }
  }
  const position=()=>Math.min(count-1,Math.floor(video.currentTime/seconds))
  async function fill(){
    if(!buffer||signal.aborted||pending||buffer.updating||document.hidden)return
    const first=position(),end=Math.min(first+sizes.length,count)
    const ranges=buffer.buffered
    for(let i=first;i<end;i++){
      const middle=(i+.5)*seconds
      let cached=false
      for(let j=0;j<ranges.length;j++){
        if(ranges.start(j)<=middle&&middle<ranges.end(j))cached=true
      }
      if(cached)continue
      // Keep the working film if a speculative request fails. Retry when
      // the playhead is within one segment of the missing frames.
      if(i===unavailable&&i>first+1)return
      pending=true
      try{
        let data
        if(i<sizes.length){
          if(!opening||i<loaded){
            loaded=0
            opening=readOpening(await download(0),sizes,fraction=>{
              if(!signal.aborted&&loader.active)loader.progress(Math.min(.99,fraction))
            })
          }
          data=(await opening.next()).value
          if(++loaded===sizes.length)await opening.return()
        }else{
          data=await download(i-sizes.length+1)
        }
        if(!signal.aborted)buffer.appendBuffer(data)
        if(i===unavailable)unavailable=-1
      }catch{
        if(!signal.aborted){
          if(i<sizes.length||i<=position()+1)onFailure()
          else unavailable=i
        }
      }finally{pending=false}
      return
    }
    if(end===count&&source.readyState==='open')source.endOfStream()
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
  return ()=>{controller.abort();opening?.return()}
}
