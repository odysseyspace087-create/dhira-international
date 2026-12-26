// Reset the deadline on progress, including the response body. An active
// download on a slow link may legitimately take much longer than one timeout.
async function* readParts(url,sizes,signal,priority,progress){
  const request=new AbortController()
  const cancel=()=>request.abort()
  signal.addEventListener('abort',cancel,{once:true})
  let reader,timeout
  function watch(){
    clearTimeout(timeout)
    timeout=setTimeout(cancel,3500)
  }
  try{
    watch()
    const response=await fetch(url,{signal:request.signal,priority})
    if(!response.ok)throw Error('Film request failed: '+response.status)
    reader=response.body.getReader()
    const total=sizes.reduce((sum,size)=>sum+size,0)
    let chunk,received=0
    for(const size of sizes){
      const part=new Uint8Array(size)
      for(let offset=0;offset<size;){
        if(!chunk?.length){
          watch()
          const {value,done}=await reader.read()
          if(done)throw Error('Incomplete film response')
          chunk=value
          received+=value.length
          progress?.(received/total)
        }
        const count=Math.min(chunk.length,size-offset)
        part.set(chunk.subarray(0,count),offset)
        offset+=count
        chunk=chunk.subarray(count)
      }
      // Don't time out while the decoder is busy or the page is hidden.
      clearTimeout(timeout)
      yield part
    }
  }finally{
    clearTimeout(timeout)
    signal.removeEventListener('abort',cancel)
    reader?.releaseLock()
  }
}

export function startStream(video,stream,duration,onBuffer,onFailure,loader){
  if(!stream||!window.MediaSource||!window.ReadableStream)return
  const type='video/mp4; codecs="'+stream.codec+'"'
  if(!MediaSource.isTypeSupported(type))return
  const {seconds,sizes,urls,lengths,start}=stream
  const source=new MediaSource()
  const controller=new AbortController()
  const {signal}=controller
  const count=urls.length+sizes.length-1
  const position=()=>Math.min(count-1,Math.floor(video.currentTime/seconds))
  let buffer,opening,busy=false,loaded=0
  const jobs=new Map()

  function cached(i){
    const ranges=buffer.buffered,middle=(i+.5)*seconds
    for(let j=0;j<ranges.length;j++){
      if(ranges.start(j)<=middle&&middle<ranges.end(j))return true
    }
    return false
  }
  function retire(i){
    const job=jobs.get(i)
    jobs.delete(i)
    clearTimeout(job.retry)
    job.request?.abort()
  }
  // Each later fragment has one owner, even when scroll and media events
  // coincide. Retries wake the pump without requiring a new scroll event.
  async function fetchPart(i,job){
    const index=i-sizes.length+1
    job.request=new AbortController()
    try{
      const priority=i<=position()+1?'high':'low'
      for await(const data of readParts(urls[index],[lengths[index]],job.request.signal,priority))
        job.data=data
    }catch{
      if(job.request.signal.aborted)return
      job.failures++
      if(job.failures>=3&&i===position())return onFailure()
      const delay=Math.min(8000,300*2**(job.failures-1))
      job.retry=setTimeout(()=>{job.retry=undefined;fill()},delay)
    }finally{
      job.request=undefined
    }
    if(!signal.aborted&&jobs.get(i)===job)fill()
  }
  async function* readOpening(){
    const progress=fraction=>{
      if(!signal.aborted&&loader.active)loader.progress(Math.min(.99,fraction))
    }
    if(start)yield* readParts(start,[sizes[0]],signal,'high')
    yield* readParts(urls[0],start?sizes.slice(1):sizes,signal,'low',progress)
  }
  async function nextOpening(){
    busy=true
    try{
      if(!opening){
        loaded=0
        opening=readOpening()
      }
      const {value}=await opening.next()
      if(signal.aborted)return
      buffer.appendBuffer(value)
      if(++loaded===sizes.length){
        opening.return()
        opening=undefined
      }
    }catch{
      if(!signal.aborted)onFailure()
    }finally{busy=false}
  }
  function fill(){
    if(!buffer||signal.aborted||busy||buffer.updating||document.hidden)return
    const first=position()
    if(start&&loaded===1&&video.readyState<2&&loader.active&&first===0)return
    if(first<sizes.length&&(loaded<sizes.length||!cached(first)))return nextOpening()

    // The opening covers two quick swipes. Start later requests in parallel
    // as soon as the rolling seven-second window approaches the boundary.
    const end=Math.min(count,first+6)
    for(const i of jobs.keys()){
      if(i>=end||i<first-1)retire(i)
    }
    let ready,complete=true
    for(let i=Math.max(first,sizes.length);i<end;i++){
      if(cached(i))continue
      complete=false
      let job=jobs.get(i)
      if(!job){
        if(jobs.size>=4)continue
        job={failures:0}
        jobs.set(i,job)
      }
      if(job.data)ready??=i
      else if(!job.request&&!job.retry)fetchPart(i,job)
    }
    if(ready!==undefined){
      const {data}=jobs.get(ready)
      retire(ready)
      try{buffer.appendBuffer(data)}catch{onFailure()}
    }else if(complete&&end===count&&source.readyState==='open')source.endOfStream()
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
  for(const event of ['loadeddata','seeked','seeking','timeupdate'])video.addEventListener(event,fill,{signal})
  document.addEventListener('visibilitychange',fill,{signal})
  video.src=URL.createObjectURL(source)
  return ()=>{
    controller.abort()
    opening?.return()
    for(const i of jobs.keys())retire(i)
  }
}
