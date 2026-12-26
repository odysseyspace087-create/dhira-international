// node tests/perf.mjs dist .qa/after.json
// Local comparative lab, not Lighthouse. Run on an otherwise idle machine.
import { chromium } from 'playwright-core'
import { writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { serve } from './http.mjs'

const [root='dist',output='.qa/perf.json']=process.argv.slice(2)

// Observe startup before page scripts execute. The blocking-time proxy covers
// first contentful paint through unlock. The click sample is not field INP.
function observe(){
  const stats=window.lab={longTasks:[],cls:0,lcpMs:null,playClickMs:null}
  let sessionStart=-Infinity,previous=-Infinity,session=0
  const watch=(type,handle)=>new PerformanceObserver(list=>list.getEntries().forEach(handle))
    .observe({type,buffered:true,...(type==='event'?{durationThreshold:16}:{})})
  watch('longtask',e=>stats.longTasks.push([Math.round(e.startTime),Math.round(e.duration)]))
  watch('largest-contentful-paint',e=>{
    if(!stats.scrollStart||e.startTime<=stats.scrollStart)stats.lcpMs=Math.round(e.startTime)
  })
  watch('layout-shift',e=>{
    if(e.hadRecentInput)return
    if(e.startTime-sessionStart>5000||e.startTime-previous>1000){session=0;sessionStart=e.startTime}
    previous=e.startTime
    stats.cls=Math.max(stats.cls,session+=e.value)
  })
  watch('event',e=>{if(e.name==='click')stats.playClickMs=e.duration})
}

async function scrub(){
  const video=document.querySelector('.film video')
  const rail=document.querySelector('.journey')
  const travel=(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)/4
  const frames=[],ticks=[],seeks=[]
  const stats=window.lab
  const tick=()=>new Promise(requestAnimationFrame)
  let seeking,callback,mediaTime=0
  video.addEventListener('seeking',()=>seeking=performance.now())
  video.addEventListener('seeked',()=>{if(seeking)seeks.push(performance.now()-seeking)})
  function present(now,frame){
    if(frame.mediaTime>mediaTime){frames.push(now);mediaTime=frame.mediaTime}
    callback=video.requestVideoFrameCallback(present)
  }
  callback=video.requestVideoFrameCallback(present)
  // Advance six seconds of footage in three seconds, at the display cadence.
  const start=stats.scrollStart=await tick()
  let time=start
  do{
    time=await tick()
    ticks.push(time)
    scrollTo({top:travel*Math.min(1,(time-start)/3000),behavior:'instant'})
  }while(time-start<3000)
  const during=frames.length
  await new Promise(resolve=>setTimeout(resolve,350))
  video.cancelVideoFrameCallback(callback)
  const gaps=ts=>ts.slice(1).map((x,i)=>x-ts[i])
  const summarize=values=>{
    const sorted=values.sort((a,b)=>a-b)
    return [.5,.95,1].map(p=>Math.round(sorted[Math.ceil(sorted.length*p)-1])||null)
  }
  return {firstChangedFrameMs:Math.round(frames[0]-ticks[0])||null,navToChangedFrameMs:Math.round(frames[0])||null,
    visibleFilmFps:+(during*1000/(time-start)).toFixed(1),rafFps:+(ticks.length*1000/(time-start)).toFixed(1),
    frameGapMs:summarize(gaps(frames.slice(0,during))),seekMs:summarize(seeks),endSeconds:mediaTime}
}

async function visit(context,mobile,cache){
  const page=await context.newPage()
  const cdp=await context.newCDPSession(page)
  const errors=[],requests=new Map()
  page.on('pageerror',e=>errors.push(e.message))
  await cdp.send('Network.enable')
  await cdp.send('Performance.enable')
  if(mobile){
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:500000,uploadThroughput:125000})
  }
  // Count encoded HTTP bytes received even for unfinished requests.
  cdp.on('Network.responseReceived',({requestId,response:r})=>{
    if(r.url.startsWith('http:'))requests.set(requestId,{file:new URL(r.url).pathname,
      status:r.status,encoding:r.headers['Content-Encoding'],bytes:Math.max(0,r.encodedDataLength)})
  })
  cdp.on('Network.dataReceived',({requestId,encodedDataLength})=>{
    const item=requests.get(requestId)
    if(item)item.bytes+=encodedDataLength
  })
  cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
    const item=requests.get(requestId)
    if(item)item.bytes=encodedDataLength
  })
  const bytes=()=>[...requests.values()].reduce((n,r)=>n+r.bytes,0)
  const heap=async()=>Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1024)
  await page.addInitScript(observe)
  await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>{
    if(document.documentElement.classList.contains('film-loading'))return false
    window.lab.unlockMs=Math.round(performance.now())
    return true
  })
  const initialBytes=bytes(),startHeapKiB=await heap()
  const still=await page.locator('html.still').count()
  const motion=still?null:await page.evaluate(scrub)
  if(!still)await page.locator('.play-journey').click({timeout:4000})
  await page.waitForTimeout(500)
  const stats=await page.evaluate(()=>{
    const s=window.lab
    s.fcpMs=Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime)||null
    s.blockingMs=s.longTasks.reduce((total,[t,d])=>total+Math.max(0,Math.min(t+d,s.unlockMs)-Math.max(t+50,s.fcpMs)),0)
    return s
  })
  const endHeapKiB=await heap()
  // Allow the first visit's outstanding download to populate the browser cache.
  await page.waitForLoadState('networkidle',{timeout:25000})
  const result={device:mobile?'mobile':'desktop',cache,...stats,initialBytes,motion,
    startHeapKiB,endHeapKiB,totalBytes:bytes(),requests:[...requests.values()],errors}
  await page.close()
  return result
}

const server=await serve(root)
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  const results=[]
  await mkdir(dirname(output),{recursive:true})
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1366,height:768}
    const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1})
    for(const cache of ['cold','warm']){
      const result=await visit(context,mobile,cache)
      const {requests,longTasks,...summary}=result
      console.log(summary)
      results.push(result)
      await writeFile(output,JSON.stringify({browser:browser.version(),root,results},null,2))
    }
    await context.close()
  }
} finally {server.close();await browser.close()}
