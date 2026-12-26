import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

// Compare the first scroll through the film in a new browser with a repeat.
// Use the time of the decoded frames, not video.currentTime during a seek.
const url=process.env.TEST_URL||pathToFileURL(resolve('Dhira-International.html')).href
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1275,height:679}})
  page.on('pageerror',e=>console.error(e))
  page.on('console',m=>console.log(m.text().slice(0,500)))
  await page.addInitScript(()=>{
    window.measurements={busy:[],loaded:0}
    new PerformanceObserver(entries=>{
      for(const t of entries.getEntries())measurements.busy.push([Math.round(t.startTime),Math.round(t.duration)])
    }).observe({type:'longtask',buffered:true})
    document.addEventListener('loadeddata',e=>{
      if(e.target.tagName==='VIDEO')measurements.loaded=performance.now()
    },true)
  })
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>{
    const video=document.querySelector('.film video')
    return !document.documentElement.classList.contains('film-loading')&&video?.readyState>=2&&!video.seeking
  })
  await page.evaluate(async()=>{
    const v=document.querySelector('.film video'),journey=document.querySelector('.journey')
    const span=journey.offsetHeight-journey.querySelector('.stage').offsetHeight
    const tick=()=>new Promise(requestAnimationFrame)
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    const elapsed=a=>Math.round(performance.now()-a)
    const summary=arr=>{
      const sorted=arr.map(Math.round).sort((a,b)=>a-b)
      return [sorted[Math.floor(sorted.length/2)],sorted[Math.floor(sorted.length*.95)],sorted.at(-1)]
    }
    let previous,seekStart,lastTime=0,gaps=[],seeks=[],raf=[],slow=[]
    v.addEventListener('seeking',()=>seekStart=performance.now())
    v.addEventListener('seeked',()=>{if(seekStart)seeks.push(elapsed(seekStart))})
    function presented(now,frame){
      if(previous!==undefined){
        const gap=now-previous
        gaps.push(gap)
        if(gap>70)slow.push([Math.round(gap),Number(frame.mediaTime.toFixed(1))])
      }
      lastTime=frame.mediaTime
      previous=now
      v.requestVideoFrameCallback(presented)
    }
    v.requestVideoFrameCallback(presented)
    console.log(JSON.stringify({ready:Math.round(measurements.loaded),dom:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),span,size:[v.videoWidth,v.videoHeight]}))
    for(let pass=0;pass<2;pass++){
      gaps=[];seeks=[];raf=[];slow=[]
      const start=performance.now()
      previous=start
      let last=start
      const length=9000
      while(last-start<length){
        const t=await tick()
        if(t>last)raf.push(t-last)
        last=t
        scrollTo({top:journey.offsetTop+span*Math.min(1,(t-start)/length),behavior:'instant'})
      }
      await wait(600)
      console.log(JSON.stringify({pass,frames:gaps.length,median_p95_max_ms:{gaps:summary(gaps),seeks:summary(seeks),raf:summary(raf)},slow:slow.slice(0,12),end:lastTime,busy:measurements.busy.splice(0).slice(0,8)}))
      if(pass===0){scrollTo(0,0);await wait(850)}
    }
  })
}finally{await browser.close()}
