// Exercise navigation with delayed HTML and an interrupted film transfer.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'

const server=await serve()
const url='http://127.0.0.1:'+server.address().port+'/'
const [respond]=server.listeners('request')
let delay=false,requests=0,streams=0
const resume=Promise.withResolvers()
server.removeListener('request',respond)
server.on('request',(req,res)=>{
  if(req.url.includes('journey-wide-1080-stream-'))streams++
  if(delay&&/journey-wide-1080-([1-9]\d*)-/.test(req.url)){
    return resume.promise.then(()=>respond(req,res))
  }
  if(req.url==='/'){
    requests++
    if(delay)return setTimeout(()=>respond(req,res),3000)
  }
  respond(req,res)
})
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  const context=await browser.newContext()
  const first=await context.newPage()
  await first.goto(url)
  await first.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await first.waitForFunction(()=>{
    const ranges=document.querySelector('video').buffered
    return ranges.length&&ranges.end(0)>11.9
  })
  // Simulate closing a tab partway through the video. Keep only the
  // first 3.6 seconds, then force a miss in the normal HTTP cache.
  await first.waitForFunction(async()=>{
    const cache=await caches.open('dhira-film-Wide-1080')
    return (await cache.keys()).length===19
  })
  await first.evaluate(async()=>{
    const cache=await caches.open('dhira-film-Wide-1080')
    for(const key of await cache.keys()){
      if(!/journey-wide-1080-[12]-/.test(key.url))await cache.delete(key)
    }
  })
  await (await context.newCDPSession(first)).send('Network.clearBrowserCache')
  const script=await first.locator('script[src]').getAttribute('src')
  await first.close()
  delay=true
  const page=await context.newPage()
  // On a return with worse network estimates, use the opening that already
  // completed. The other rendition may have no cached frames at all.
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{
    value:{effectiveType:'3g',rtt:300,downlink:1.5}
  }))
  const start=Date.now()
  const result=await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>!document.documentElement.classList.contains('film-loading'))
  const elapsed=Date.now()-start
  assert.ok(result.fromServiceWorker())
  assert.equal(await page.locator('script[src]').getAttribute('src'),script)
  assert.equal(await page.locator('video:first-of-type').evaluate(v=>v.videoWidth),1920)
  const buffered=await page.locator('video:first-of-type').evaluate(v=>v.buffered.end(0))
  assert.ok(Math.abs(buffered-3.6)<.01,'A cached wheel gesture should be available during a stall')
  resume.resolve()
  await page.waitForFunction(()=>document.querySelector('video').buffered.end(0)>23.9)
  assert.equal(streams,1,'Cached prefix should resume with individual missing fragments')
  assert.equal(requests,2,'Network revalidation is still required')
  assert.ok(elapsed<2500,'Repeat visit should recover before delayed HTML arrives')
  delay=false
  const direct=await page.goto(url+'?preview=1')
  assert.ok(!direct.fromServiceWorker(),'Query navigations should bypass the cache')
  console.log('Repeat visit ready in',elapsed,'ms with 3000 ms HTML delay. Query bypass passed.')
}finally{
  resume.resolve()
  await browser.close()
  server.close()
}
