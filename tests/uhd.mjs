// Exercise the production selection, actual decoded video and scroll timeline.
// Keep the delivery test independent of live catalogue and enquiry services.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'

const server=process.env.TEST_URL?null:await serve()
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
const scenes=[[0,0],[3.1,1.81],[6.4,4.25],[10.2,8.75],[13.5,11.3],[16.9,15.4],[23.45,19]]
try{
  // Check both orientations with the same 3,072 physical pixels on the long
  // edge. A high-DPI display alone must not select a heavyweight motion track.
  for(const [width,height,dpr,downlink,cores,memory,expected,timeline] of [
    [1536,864,2,60,12,8,1080,true], [432,768,4,60,12,8,2160,true],
    [1536,864,1,24,4,4,1080,true],  [390,844,3,24,4,4,1080,true],
    [1536,864,2,10,12,8,1080,true],  [390,844,3,10,8,8,720,true],
    [1536,864,2,60,8,8,1080], [1536,864,2,60,12,4,1080],
    [1536,864,2,3,8,8,1080], [1536,864,2,1.5,2,2,1080],
    [390,844,2,1.5,4,4,540]
  ]){
    const portrait=width<height
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,
      isMobile:portrait,hasTouch:portrait,serviceWorkers:'block'})
    const files=new Set(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{
      // A stationary frame may fetch a separate MP4 byte range for detail.
      // Count only the primary MediaSource segments and continuation.
      const match=r.url().match(/journey-(wide|portrait)(?:-(540|1080|2160))?-[\w-]+\.m4s$/)
      if(match)files.add(match[1]+'-'+(match[2]||720))
    })
    await page.route('**/api/business*',r=>r.fulfill({json:[]}))
    await page.addInitScript(({speed,cores,memory})=>{
      Object.defineProperty(navigator,'connection',{value:{effectiveType:speed<2?'3g':'4g',downlink:speed,rtt:speed<4?200:40}})
      Object.defineProperty(navigator,'deviceMemory',{value:memory})
      Object.defineProperty(navigator,'hardwareConcurrency',{value:cores})
    },{speed:downlink,cores,memory})
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#film-loader',{state:'detached',timeout:18000})
    const video=page.locator('.journey video:first-of-type')
    const size=await video.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration])
    const long=expected*16/9
    assert.deepEqual(size.slice(0,2),portrait?[expected,long]:[long,expected])
    assert(Math.abs(size[2]-24)<.001,'The 720 frames must span 24 seconds')
    if(timeline){
      for(const [seconds,chapter] of [...scenes,...scenes.slice(0,-1).reverse()]){
        await page.evaluate(t=>{
          const rail=document.querySelector('.journey')
          scrollTo({top:rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*t/24,behavior:'instant'})
        },seconds)
        await page.waitForFunction(([t,c])=>{
          const v=document.querySelector('.journey video')
          return v.paused&&!v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-t)<.07&&
            document.querySelector('.story.current')?.dataset.start===String(c)
        },[seconds,chapter],{timeout:12000})
        if(chapter===19)assert.equal(await page.locator('.film-pins.interactive button').count(),11)
      }
    }
    const variant=(portrait?'portrait':'wide')+'-'+expected
    assert.match(await video.evaluate(v=>v.currentSrc),/^blob:/,'Primary motion must stay on the segmented stream')
    assert.deepEqual([...files],[variant])
    assert.deepEqual(errors,[])
    console.log(variant,downlink+' Mbps',size.join(' × '),timeline?'all chapters forward and back':'selected once')
    await page.close()
  }
}finally{
  await browser.close()
  server?.close()
}
