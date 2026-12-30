// The high resolution overlay must match the stopped frame. It must never
// replace the motion player or start a second full-length video download.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {serve} from './http.mjs'
const server=process.env.TEST_URL?null:await serve()
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  for(const [width,height,scale,expected,memory] of [[1536,864,1,1080,8],[390,844,3,2160,8],[390,844,3,1080,4]]){
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height},deviceScaleFactor:scale,serviceWorkers:'block'})
    const ranges=[],errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{
      if(r.url().includes('/journey-')&&r.url().endsWith('.mp4'))ranges.push(r.headers().range)
    })
    await page.addInitScript(memory=>{
      Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:9,rtt:40}})
      Object.defineProperty(navigator,'hardwareConcurrency',{value:8})
      Object.defineProperty(navigator,'deviceMemory',{value:memory})
    },memory)
    await page.route('**/api/business',r=>r.fulfill({json:[]}))
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#film-loader',{state:'detached'})
    const video=page.locator('.film video:first-of-type')
    const detail=page.locator('.film canvas.film-detail')
    const go=time=>page.evaluate(t=>{
      const rail=document.querySelector('.journey')
      scrollTo({top:rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*t/24,behavior:'instant'})
    },time)
    assert.equal(await video.evaluate(v=>Math.min(v.videoWidth,v.videoHeight)),720)
    assert.equal(ranges.length,0)
    for(const t of [6.15,23.45,3.52]){
      await go(t)
      await page.waitForFunction(t=>{
        const v=document.querySelector('video')
        return !v.seeking&&Math.abs(v.currentTime-t)<.06
      },t)
      await detail.waitFor({state:'visible',timeout:12000})
      const [resolution,delta]=await detail.evaluate(el=>{
        const c=document.createElement('canvas')
        c.width=48;c.height=32
        const ctx=c.getContext('2d',{willReadFrequently:true})
        const sample=image=>{
          ctx.drawImage(image,0,0,48,32)
          return ctx.getImageData(0,0,48,32).data
        }
        const a=sample(el),b=sample(document.querySelector('video'))
        return [Math.min(el.width,el.height),a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length]
      })
      assert.equal(resolution,expected)
      assert(delta<12,'Overlay must match decoded motion frame, delta '+delta)
    }
    await page.locator('.play-journey').click()
    await detail.waitFor({state:'hidden'})
    await page.waitForFunction(()=>document.querySelector('video').currentTime>3.9)
    assert.equal(ranges.length,3)
    const sizes=ranges.map(range=>{
      const [,start,end]=range.match(/^bytes=(\d+)-(\d+)$/)
      return +end-Number(start)+1
    })
    assert(sizes.every(n=>n>0&&n<1000000))
    await page.locator('.play-journey').click()
    await page.evaluate(()=>scrollTo(0,document.body.scrollHeight))
    await page.waitForFunction(()=>document.querySelector('.film canvas.film-detail').width===0)
    assert.deepEqual(errors,[])
    console.log(width,height,'matched stills at',expected,'pixels using ranges of',sizes,'bytes')
    await page.close()
  }
}finally{await browser.close();server?.close()}
