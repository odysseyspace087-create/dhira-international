// Reset the deadline on progress, including the response body. An active
// download on a slow link may legitimately take much longer than one timeout.
async function* readParts(url,sizes,signal,priority,{progress,credentials='same-origin',idleMs=3500,from}={}){
  const request=new AbortController()
  const cancel=()=>request.abort()
  signal.addEventListener('abort',cancel,{once:true})
  let reader,timeout
  function watch(){
    clearTimeout(timeout)
    timeout=setTimeout(cancel,idleMs)
  }
  try{
    watch()
    // Let an in-flight opening finish populating the HTTP cache across
    // a quick navigation. Rotation and explicit skip still cancel it.
    const headers=from===undefined?undefined:{Range:'bytes='+from+'-'}
    const response=await fetch(url,{signal:request.signal,priority,headers,credentials,keepalive:!!progress})
    if(!response.ok)throw Error('Film request failed: '+response.status)
    const total=sizes.reduce((sum,size)=>sum+size,0)
    if(from!==undefined){
      const range='bytes '+from+'-'+(from+total-1)+'/'+(from+total)
      if(response.status!==206||response.headers.get('Content-Range')!==range){
        cancel()
        throw Error('Incorrect film byte range')
      }
    }
    reader=response.body.getReader()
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

// A browser may skip a large response in its HTTP cache, and an early
// navigation can discard the entire partial transfer. Keep completed
// fragments independently. Only the current hashes for each rendition
// survive a change to the film. Storage is optional in private contexts.
async function fragmentCache(stream){
  try{
    const cache=await caches.open('dhira-film-'+stream.variant+(stream.start?'':'-540'))
    const current=new Set(stream.urls.map(url=>new URL(url,location.href).href))
    for(const key of await cache.keys()){
      if(!current.has(key.url))cache.delete(key).catch(()=>{})
    }
    return cache
  }catch{}
}

// A decoded frame and an animation tick can both precede the browser's
// actual paint. Give the opening video priority over the large background
// transfer. Hidden posters, older browsers and early input can suppress the
// paint notification, so never hold the network for more than 180 ms.
function openingPaint(video){
  if(!window.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint'))
    return new Promise(requestAnimationFrame)
  return new Promise(resolve=>{
    const observer=new PerformanceObserver(list=>{
      if(list.getEntries().some(entry=>entry.element===video))finish()
    })
    const timer=setTimeout(finish,180)
    function finish(){
      clearTimeout(timer)
      observer.disconnect()
      resolve()
    }
    observer.observe({type:'largest-contentful-paint',buffered:true})
  })
}

export function startStream(video,stream,duration,onBuffer,onFailure,loader,primePreview){
  if(!stream||!window.MediaSource||!window.ReadableStream)return
  const type='video/mp4; codecs="'+stream.codec+'"'
  if(!MediaSource.isTypeSupported(type))return
  const {seconds,sizes,urls,body,start}=stream
  const source=new MediaSource()
  const controller=new AbortController()
  const {signal}=controller
  const count=sizes.length
  const transfer=new AbortController()
  const storage=fragmentCache(stream)
  const paintFirst=start&&loader.active&&!window.dhiraOpening?.returning&&matchMedia('(pointer: fine)').matches
  const position=()=>Math.min(count-1,Math.floor(video.currentTime/seconds))
  let buffer,opening,cache,busy=false,loaded=0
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
    job.request=new AbortController()
    try{
      const priority=i===position()?'high':'low'
      job.data=await saved(i)
      if(!job.data&&!job.request.signal.aborted){
        // Public fragments need no cookies. Chrome can use a different
        // connection pool if the original HTTP/2 session stopped responding.
        // A protected preview may need the normal same-origin credentials.
        const credentials=job.failures%2?'same-origin':'omit'
        for await(const data of readParts(urls[i],[sizes[i]],job.request.signal,priority,{credentials})){
          job.data=data
          save(i,data)
        }
      }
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
  function save(i,data){
    cache?.put(urls[i],new Response(data)).catch(()=>{})
  }
  async function saved(i){
    if(!cache)return
    try{
      const part=await cache.match(urls[i])
      const data=await part?.arrayBuffer()
      if(data?.byteLength===sizes[i])return data
    }catch{}
  }
  // The normal path streams all frames on a single connection after the
  // intro. Retain decoded ranges when a jump or failure switches to parts.
  async function* readFilm(){
    if(start){
      yield* readParts(urls[0],[sizes[0]],transfer.signal,'high')
      // Let a fresh desktop finish painting the warmed frame before a
      // multi-megabyte fetch competes for resources. Touch devices start
      // immediately so the longer swipe buffer can fill while decoding.
      if(paintFirst&&position()===0)await openingPaint(video)
    }
    cache=await storage
    if(transfer.signal.aborted)return
    const first=start?1:0
    // Resume at the first gap if a previous visit saved only a prefix.
    for(let i=first;cache&&i<count;i++){
      const part=await saved(i)
      if(transfer.signal.aborted)return
      if(!part){
        if(i===first)break
        stopTransfer()
        return
      }
      yield part
      if(i===count-1)return
    }
    if(start&&position()===0){
      await primePreview()
      if(transfer.signal.aborted)return
    }
    const progress=fraction=>{
      if(!signal.aborted&&loader.active)loader.progress(Math.min(.99,fraction))
    }
    try{
      // Separate the public continuation from the connection that carried
      // HTML and supporting assets. Compact preloads keep their original mode.
      const credentials=start?'omit':'same-origin'
      for await(const part of readParts(body,sizes.slice(first),transfer.signal,'auto',{progress,credentials,idleMs:start?2600:3500})){
        save(loaded,part)
        yield part
      }
    }catch(error){
      // Resume on the other connection before starting parallel requests.
      // Invalid ranges and further stalls fall back to individual files.
      if(transfer.signal.aborted||!loaded)throw error
      const from=sizes.slice(first,loaded).reduce((n,size)=>n+size,0)
      const credentials=start?'same-origin':'omit'
      for await(const part of readParts(body,sizes.slice(loaded),transfer.signal,'high',{from,credentials,idleMs:start?1500:3500})){
        save(loaded,part)
        yield part
      }
    }
  }
  function stopTransfer(){
    transfer.abort()
    opening?.return()
    opening=undefined
  }
  async function nextFragment(){
    busy=true
    try{
      opening??=readFilm()
      const {value}=await opening.next()
      if(transfer.signal.aborted)return
      buffer.appendBuffer(value)
      loaded++
      if(loaded===(start?1:5)){
        const hint=window.dhiraOpening
        if(hint?.href===(start?urls[0]:body)){
          try{
            localStorage.setItem(hint.key,JSON.stringify({href:hint.href,until:Date.now()+600000}))
          }catch{} // Buffering does not require local storage.
        }
      }
      if(loaded===count){
        await opening.next()
        stopTransfer()
      }
    }catch{
      if(!signal.aborted&&!transfer.signal.aborted){
        stopTransfer()
        if(!loaded)return onFailure()
      }
    }finally{
      busy=false
      if(!signal.aborted&&transfer.signal.aborted)fill()
    }
  }
  function fill(){
    if(!buffer||signal.aborted||buffer.updating||document.hidden||source.readyState==='ended')return
    const first=position()
    if(!transfer.signal.aborted){
      if(loaded&&first>loaded)stopTransfer()
      else{
        if(busy||paintFirst&&loaded===1&&first===0&&(video.readyState<2||video.seeking))return
        return nextFragment()
      }
    }
    if(busy)return
    // Resume the whole remaining transfer even when we still have several
    // seconds in reserve. Waiting for a near-empty buffer costs retry time.
    // On a big jump reserve a slot for the frame the visitor needs now.
    // Afterwards wrap around to repair skipped footage for reverse scroll.
    if(jobs.size>=4&&!cached(first)&&!jobs.has(first)){
      // Keep in-flight downloads. Cancelling them on every scroll tick
      // could prevent any fragment from completing on a slow connection.
      const waiting=[...jobs.keys()].find(i=>jobs.get(i).retry)
      if(waiting!==undefined)retire(waiting)
    }
    let ready,complete=true
    // Cover both sides of a jump first so reversing needs no new round trip.
    for(let offset=0;offset<count;offset++){
      const distance=offset%2===1?(offset+1)/2:-offset/2
      const i=first<2?(first+offset)%count:(first+distance+count)%count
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
    }else if(complete&&source.readyState==='open')source.endOfStream()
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
    stopTransfer()
    for(const i of jobs.keys())retire(i)
  }
}
