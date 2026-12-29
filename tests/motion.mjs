import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome',headless:true})
const url=process.env.TEST_URL||pathToFileURL(resolve('index.html')).href
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  page.on('console',m=>{if(m.type()!=='debug')console.log(m.text().slice(0,200))})
  await page.goto(url)
  await page.waitForFunction(()=>{
    const video=document.querySelector('.journey video')
    return !document.documentElement.classList.contains('film-loading')&&video?.readyState>=2&&!video.seeking
  })
  assert.deepEqual(await page.locator('.journey video:first-of-type').evaluate(v=>[v.videoWidth,v.videoHeight]),[1920,1080])
  console.table(await page.evaluate(async()=>{
    const video=document.querySelector('.journey video')
    const rail=document.querySelector('.journey')
    const top=rail.offsetTop
    const shift=rail.offsetHeight-document.querySelector('.stage').offsetHeight
    const counts=[]
    const points=[0,1.81,4.25,8.75,11.3,15.4,19,24,0]
    let decoded=0,callback
    const presented=()=>{
      decoded++
      callback=video.requestVideoFrameCallback(presented)
    }
    if(video.requestVideoFrameCallback)callback=video.requestVideoFrameCallback(presented)
    for(let i=1;i<points.length;i++){
      const start=points[i-1],end=points[i]
      const first=decoded
      const delta=[]
      const base=performance.now()
      let last=base
      const duration=end===0?4800:1800
      while(last-base<duration){
        const now=await new Promise(requestAnimationFrame)
        if(now-last>60)console.log('Slow frame at '+((scrollY-top)/shift).toFixed(3)+' ('+Math.round(now-last)+'ms)')
        if(now-last>=1)delta.push(Math.round(now-last))
        last=now
        const target=start+(end-start)*Math.min(1,(now-base)/duration)
        scrollTo({top:top+target/24*shift,behavior:'instant'})
      }
      delta.sort((a,b)=>a-b)
      counts.push({start,end,frames:delta.length,medianMs:delta[delta.length>>1],worstMs:delta.at(-1),
        videoFrames:callback===undefined?'unavailable':decoded-first,filmSeconds:video.currentTime.toFixed(2)})
    }
    if(callback!==undefined)video.cancelVideoFrameCallback(callback)
    return counts
  }))
  await page.waitForFunction(()=>{
    const video=document.querySelector('.journey video')
    return !video.seeking && video.readyState>=2 && video.currentTime<.09
  },null,{timeout:3000})
  const chapter=page.locator('.journey .story.current')
  assert.equal(await chapter.getAttribute('data-start'),'0')
  console.log('Return to start',await chapter.locator('.kicker').innerText())
} finally {await browser.close()}
