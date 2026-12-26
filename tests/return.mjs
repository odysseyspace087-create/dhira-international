// Exercise a real navigation while the server delays only the HTML.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'

const server=await serve()
const url='http://127.0.0.1:'+server.address().port+'/'
const [respond]=server.listeners('request')
let delay=false,requests=0
server.removeListener('request',respond)
server.on('request',(req,res)=>{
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
  assert.equal(await page.locator('video').evaluate(v=>v.videoWidth),1280)
  assert.equal(requests,2,'Network revalidation is still required')
  assert.ok(elapsed<2500,'Repeat visit should recover before delayed HTML arrives')
  delay=false
  const direct=await page.goto(url+'?preview=1')
  assert.ok(!direct.fromServiceWorker(),'Query navigations should bypass the cache')
  console.log('Repeat visit ready in',elapsed,'ms with 3000 ms HTML delay. Query bypass passed.')
}finally{
  await browser.close()
  server.close()
}
