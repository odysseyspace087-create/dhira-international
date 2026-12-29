// Run after node build.mjs --web. Use a real partial HTTP response because
// a rejected fetch doesn't exercise a stalled response.arrayBuffer().
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'
import {readdir,readFile} from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
const server=await serve()
const url='http://127.0.0.1:'+server.address().port+'/'
const segment=/\/journey-wide-1080-10-[\w]+\.m4s(?:\?|$)/
const [serveFile]=server.listeners('request')
const files=await readdir('dist/static')
const partial=Buffer.concat(await Promise.all(Array.from({length:9},(_,i)=>
  readFile('dist/static/'+files.find(f=>f.startsWith('journey-wide-1080-'+(i+1)+'-'))))))
const prefix=Buffer.concat(await Promise.all([1,2].map(i=>
  readFile('dist/static/'+files.find(f=>f.startsWith('journey-wide-1080-'+i+'-'))))))

async function check(mode){
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  await page.context().addCookies([{url,name:'test-session',value:'present'}])
  page.setDefaultTimeout(16000)
  const errors=[],stationary=Promise.withResolvers()
  let attempts=0,closed=false
  const cookies=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(/\/journey-.*-1080-.*\.mp4(?:\?|$)/.test(r.url()))errors.push('Unexpected native fallback '+r.url())
  })
  async function intercept(req,res){
    // Exercise range recovery even if the optional preview is unavailable.
    if(mode==='opening'&&req.url.includes('/preview-wide-'))return res.writeHead(503).end()
    if(req.url.includes('journey-wide-1080-stream-')){
      // Exercise fragment fallback on a CDN that ignores a range header.
      if(req.headers.range)return res.writeHead(200,{'Cache-Control':'no-store'}).end(prefix)
      if(mode==='opening'){
        // Reproduce an interrupted connection with 3.6 s buffered.
        res.once('close',()=>closed=true)
        res.writeHead(200,{'Content-Type':'video/iso.segment','Cache-Control':'no-store'})
        res.write(prefix)
        return
      }
      // The main response stops at 12 seconds. The player must request
      // missing fragments while keeping the first half of the movie.
      res.writeHead(200,{'Content-Type':'video/iso.segment','Cache-Control':'no-store'}).end(partial)
      return
    }
    if(segment.test(req.url)&&mode!=='opening'){
      const attempt=++attempts
      cookies.push(!!req.headers.cookie)
      // Fail after the last seek. Recovery must not depend on another scroll.
      await stationary.promise
      if((mode==='errors'&&attempt<=2)||(mode==='rotate'&&attempt===1)){
        res.writeHead(503,{'Cache-Control':'no-store'}).end()
        return
      }
      if((mode==='stall'&&attempt===1)||(mode==='rotate'&&attempt===2)){
        res.once('close',()=>closed=true)
        res.writeHead(200,{'Content-Type':'video/iso.segment','Content-Length':4096,'Cache-Control':'no-store'})
        res.write(Buffer.alloc(2048))
        return
      }
    }
    serveFile(req,res)
  }
  server.off('request',serveFile).on('request',intercept)
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    if(mode==='opening'){
      await page.waitForFunction(()=>!document.documentElement.classList.contains('film-loading'))
      const start=await page.locator('video:first-of-type').evaluate(v=>v.buffered.end(0))
      assert.ok(closed&&start>=6,'Desktop should recover enough of the opening before unlock')
      await page.evaluate(()=>{
        const rail=document.querySelector('.journey')
        scrollTo(0,rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*22/24)
      })
      await page.waitForFunction(()=>{
        const v=document.querySelector('video')
        return v.currentTime>21.9&&!v.seeking&&v.buffered.length===1&&v.buffered.end(0)>23.9
      })
      assert.deepEqual(errors,[])
      console.log('Stalled 3.6 s opening recovered before unlock. Jump and gap repair passed.')
      return
    }
    await page.waitForFunction(()=>{
      const v=document.querySelector('video')
      return !document.documentElement.classList.contains('film-loading')&&v.buffered.length&&v.buffered.end(0)>=11.99
    })
    const src=await page.evaluate(()=>{
      const rail=document.querySelector('.journey')
      scrollTo(0,rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*10.7/24)
      return rail.querySelector('video').currentSrc
    })
    assert.match(src,/^blob:/)
    await page.waitForFunction(()=>{
      const v=document.querySelector('video')
      return v.paused&&!v.seeking&&Math.abs(v.currentTime-10.7)<.05
    })
    // Outlast the 220 ms easing tween and any final seeked/timeupdate events.
    await page.waitForTimeout(300)
    const retry=mode==='rotate'?page.waitForResponse(r=>segment.test(r.url())&&r.status()===200):null
    stationary.resolve()
    if(retry){
      await retry
      await page.setViewportSize({width:390,height:844})
      await page.waitForFunction(old=>{
        const v=document.querySelector('video')
        return v.currentSrc!==old&&v.currentSrc.startsWith('blob:')&&v.videoHeight>v.videoWidth&&
          v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-10.7)<.1
      },src)
      // The new orientation continues preloading UHD after HD is playable.
      // Verify the new media is buffered instead of waiting for global idle.
      await page.waitForFunction(()=>{
        const r=document.querySelector('video').buffered
        return r.length===1&&r.start(0)<.01&&r.end(0)>23.9
      })
    }else{
      await page.waitForFunction(()=>{
        const v=document.querySelector('video'),b=v.buffered
        return b.length&&b.start(0)<.01&&b.end(0)>=16.7
      })
      const v=await page.locator('video:first-of-type').evaluate(el=>[el.currentSrc,el.currentTime,el.paused])
      assert.equal(v[0],src,'The original MediaSource should recover')
      assert.ok(v[2]&&Math.abs(v[1]-10.7)<.05,'Recovery moved the paused frame')
    }
    if(mode!=='errors')assert.ok(closed,'The stalled request should be cancelled')
    assert.ok(attempts>=2&&attempts<=8,'Unexpected segment retries: '+attempts)
    assert.deepEqual(cookies.slice(0,2),[false,true],'First retry should omit credentials, then support protected previews')
    assert.deepEqual(errors,[])
    console.log(mode+' recovery passed with '+attempts+' requests to fragment 10')
  }finally{
    stationary.resolve()
    await page.close()
    server.off('request',intercept).on('request',serveFile)
  }
}
try{
  for(const mode of ['opening','errors','stall','rotate'])await check(mode)
}finally{
  server.close()
  server.closeAllConnections()
  await browser.close()
}
