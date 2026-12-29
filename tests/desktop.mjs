// Real browser decodes. No lower-resolution requests even with a slow
// network estimate, narrow window, limited memory, or failed CDN transfer.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {serve} from './http.mjs'

const server=process.env.TEST_URL?null:await serve()
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
const local=!!server
const main='.film video:first-of-type'
const go=(page,t)=>page.evaluate(seconds=>{
  const rail=document.querySelector('.journey')
  scrollTo({top:rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*seconds/24,behavior:'instant'})
},t)
async function run(mode,width,height){
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'})
  const errors=[],requests=[]
  const start=Date.now()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(/\.(mp4|m4s)$/.test(r.url()))requests.push(r.url().split('/').at(-1))
  })
  page.setDefaultTimeout(local?16000:90000)
  if(local){
    await page.route('**/api/business*',r=>r.fulfill({json:[]}))
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'connection',{value:{effectiveType:'3g',downlink:1.5,rtt:320}})
      Object.defineProperty(navigator,'deviceMemory',{value:4})
      Object.defineProperty(navigator,'hardwareConcurrency',{value:4})
    })
    if(mode==='native')await page.route('**/*.m4s',r=>r.abort())
    if(mode==='4k-error')await page.route('**/*-2160-*.mp4',r=>r.abort())
  }
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!document.documentElement.classList.contains('film-loading'))
    const elapsed=Date.now()-start
    const v=page.locator(main)
    assert.deepEqual(await v.evaluate(el=>[el.videoWidth,el.videoHeight]),width>=height?[1920,1080]:[1080,1920])
    assert.equal(await page.evaluate(()=>document.querySelectorAll('.film video').length>0),true)
    if(mode==='native')assert.match(await v.evaluate(el=>el.currentSrc),/-1080-.*\.mp4/)
    if(mode==='4k-error'||mode==='native'){
      if(mode==='4k-error')await page.waitForRequest(r=>r.url().includes('-2160-'),{timeout:3000}).catch(()=>{})
      await go(page,19.6)
      await page.waitForFunction(()=>{
        const v=document.querySelector('video')
        return v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-19.6)<.05
      })
      if(mode==='4k-error')assert(requests.some(r=>r.includes('-2160-')))
      assert.equal(await v.evaluate(el=>el.videoHeight),1080)
    }else{
      const ultra=page.locator('.film-uhd')
      await ultra.waitFor({state:'visible'})
      console.log(mode,'HD ready',elapsed,'ms, 4K displayed',Date.now()-start,'ms')
      assert.deepEqual(await ultra.evaluate(el=>[el.videoWidth,el.videoHeight]),width>=height?[3840,2160]:[2160,3840])
      const downloads=requests.filter(r=>r.includes('-2160-'))
      assert.equal(new Set(downloads).size,1)
      if(local)assert.equal(downloads.length,1)
      for(const time of [6.15,23.45,3.5]){
        await go(page,time)
        await page.waitForFunction(time=>{
          const base=document.querySelector('.film video')
          const u=document.querySelector('.film-uhd')
          return u&&!u.hidden&&!u.seeking&&Math.abs(u.currentTime-time)<.06&&
            !base.seeking&&Math.abs(base.currentTime-u.currentTime)<.02
        },time)
      }
      await page.locator('.play-journey').click()
      await page.waitForFunction(()=>{
        const u=document.querySelector('.film-uhd')
        return !u.hidden&&!u.paused&&u.currentTime>4.5
      })
      await page.mouse.wheel(0,450)
      await page.waitForFunction(()=>{
        const u=document.querySelector('.film-uhd'),base=document.querySelector('.film video')
        return u.paused&&base.paused&&!base.seeking&&base.currentTime>4.7
      })
      await go(page,0)
      await page.waitForFunction(()=>document.querySelector('.film video').currentTime<.05)
      assert.equal(await page.locator('.play-journey').getAttribute('aria-pressed'),'false')
    }
    assert.deepEqual(requests.filter(file=>!/-1080-|-2160-/.test(file)),[])
    assert.deepEqual(errors,[])
    console.log(mode,'passed',requests.length,'requests, no sub-1080p media')
  }finally{await page.close()}
}
try{
  await run('wide',1536,864)
  if(local){
    await run('narrow desktop',720,1000)
    await run('native',1366,768)
    await run('4k-error',1366,768)
  }
}finally{await browser.close();server?.close()}
