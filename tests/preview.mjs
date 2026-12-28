// Stall before the normal opening reserve and verify scrolling can still begin.
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'

const server=await serve(),[respond]=server.listeners('request')
const files=await readdir('dist/static')
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
async function check(variant,width,height,compact=false,offline=false){
  const prefix='journey-'+variant+(compact?'-540-':'-')
  const asset=id=>readFile('dist/static/'+files.find(name=>name.startsWith(prefix+id+'-')))
  const body=await asset('stream')
  const opening=compact?Buffer.concat([await asset(0),await asset(1)]):await asset(1)
  assert.ok(body.subarray(0,opening.length).equals(opening))
  const gate=Promise.withResolvers()
  let stalled=false,preview=false,previewFirst=false
  async function intercept(req,res){
    if(req.url.startsWith('/static/preview-'+variant+'-'))preview=true
    if(offline&&req.url.startsWith('/static/journey-')&&/\.(m4s|mp4)$/.test(req.url)){
      await gate.promise
      if(!res.destroyed)res.writeHead(503).end()
      return
    }
    if(req.url.startsWith('/static/'+prefix)&&req.url.endsWith('.m4s')){
      if(!stalled&&req.url.includes('-stream-')&&!req.headers.range){
        previewFirst=preview
        stalled=true
        res.writeHead(200,{'Content-Type':'video/iso.segment','Content-Length':body.length})
        res.write(opening)
        await gate.promise
        if(!res.destroyed)res.end(body.subarray(opening.length))
        return
      }
      // Hold both byte-range retries and individual fragment requests.
      if(!req.url.startsWith('/static/'+prefix+'0-'))await gate.promise
    }
    if(!res.destroyed)respond(req,res)
  }
  const page=await browser.newPage({viewport:{width,height},isMobile:width<height,hasTouch:width<height,serviceWorkers:'block'})
  page.setDefaultTimeout(8000)
  server.off('request',respond).on('request',intercept)
  try{
    await page.addInitScript(compact=>{
      Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:compact?3:10,rtt:40}})
      Object.defineProperty(navigator,'hardwareConcurrency',{value:8})
      Object.defineProperty(navigator,'deviceMemory',{value:8})
    },compact)
    await page.route('**/api/business*',r=>r.fulfill({json:[]}))
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'})
    if(offline){
      await page.waitForFunction(()=>{
        const v=document.querySelector('.film video')
        return !document.documentElement.classList.contains('film-loading')&&v.videoWidth===360&&v.readyState>=2
      })
      for(const seconds of [23.45,3]){
        await page.evaluate(t=>{
          const rail=document.querySelector('.journey')
          scrollTo({top:rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*t/24,behavior:'instant'})
        },seconds)
        await page.waitForFunction(t=>{
          const v=document.querySelector('.film video')
          return !v.seeking&&Math.abs(v.currentTime-t)<.08
        },seconds)
      }
      console.log('The compact player used the downloaded preview when all primary video traffic was blocked.')
      return
    }
    await page.waitForFunction(()=>{
      const v=document.querySelector('.film video:first-of-type')
      return !document.documentElement.classList.contains('film-loading')&&v.buffered.length&&
        Math.abs(v.buffered.end(0)-2.4)<.02&&document.querySelector('.film-preview')?.readyState>=2
    })
    assert.ok(stalled&&preview)
    assert.ok(previewFirst,'The preview must get a head start on the large transfer')
    assert.ok(await page.evaluate(()=>performance.now()-performance.getEntriesByType('resource')
      .find(r=>r.name.includes('/preview-')).responseEnd<2000),'A decoded preview should unlock the animation promptly')
    const src=await page.locator('.film video:first-of-type').evaluate(v=>v.currentSrc)
    assert.match(src,/^blob:/)
    for(const [target,chapter] of [[14,11.3],[23.45,19],[11,8.75]]){
      await page.evaluate(t=>{
        const rail=document.querySelector('.journey')
        scrollTo({top:rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*t/24,behavior:'instant'})
      },target)
      await page.waitForFunction(([t,c])=>{
        const v=document.querySelector('.film-preview:not([hidden])')
        return v?.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-t)<.15&&
          document.querySelector('.story.current')?.dataset.start===String(c)
      },[target,chapter],{timeout:1800})
    }
    gate.resolve()
    const recovered=src=>{
      const v=document.querySelector('.film video:first-of-type')
      return v.currentSrc===src&&v.readyState>=2&&v.paused&&!v.seeking&&Math.abs(v.currentTime-11)<.04&&
        !document.querySelector('.film-preview:not([hidden])')&&document.querySelector('.story.current')?.dataset.start==='8.75'
    }
    await page.waitForFunction(recovered,src)
    await page.waitForTimeout(300)
    assert.ok(await page.evaluate(recovered,src),'The recovered frame should stay put')
    console.log(variant,compact?540:720,'preview covered jumps and returned to the precise frame.')
  }finally{
    gate.resolve()
    await page.close()
    server.off('request',intercept).on('request',respond)
  }
}
try{
  await check('wide',1366,768)
  await check('portrait',390,844)
  await check('portrait',390,844,true)
  await check('portrait',390,844,true,true)
}finally{
  server.close()
  server.closeAllConnections()
  await browser.close()
}
