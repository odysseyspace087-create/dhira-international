// Interrupt a compact transfer and check that a return needs no video network.
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {serve} from './http.mjs'

const server=await serve()
const base='http://127.0.0.1:'+server.address().port+'/'
const [respond]=server.listeners('request')
const files=await readdir('dist/static')
const prefix=Buffer.concat(await Promise.all(Array.from({length:5},(_,i)=>
  readFile('dist/static/'+files.find(f=>f.startsWith('journey-wide-540-'+i+'-'))))))
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  for(const valid of [true,false]){
    const ctx=await browser.newContext({isMobile:true,hasTouch:true})
    const requests=[]
    let blocked=false
    await ctx.addInitScript(()=>Object.defineProperty(navigator,'connection',{
      value:{effectiveType:'3g',rtt:200,downlink:1.6}
    }))
    server.removeAllListeners('request')
    server.on('request',(req,res)=>{
      if(/\.(m4s|mp4)$/.test(req.url)){
        requests.push([req.url,req.headers.range])
        if(blocked)return res.writeHead(503).end()
        if(req.url.includes('wide-540-stream')){
          if(!req.headers.range||!valid)
            return res.writeHead(200,{'Cache-Control':'no-store'}).end(prefix)
        }
      }
      respond(req,res)
    })
    const first=await ctx.newPage()
    await first.goto(base)
    await first.waitForFunction(()=>{
      const v=document.querySelector('video')
      return v.buffered.length&&v.buffered.end(0)>23.9
    },null,{timeout:12000})
    await first.evaluate(async()=>{
      const cache=await caches.open('dhira-film-Wide-540')
      for(let i=0;i<80;i++){
        if((await cache.keys()).length===20)return
        await new Promise(resolve=>setTimeout(resolve,50))
      }
      throw Error('Missing compact cache entries')
    })
    assert.deepEqual(requests.map(r=>r[1]).filter(Boolean),['bytes='+prefix.length+'-'])
    assert.ok(requests.filter(([path])=>path.includes('/preview-')).length<=1)
    assert.equal(requests.filter(([path])=>path.includes('/journey-')&&!path.includes('stream')).length,valid?0:15)
    await (await ctx.newCDPSession(first)).send('Network.clearBrowserCache')
    await first.close()
    requests.length=0
    blocked=true
    const next=await ctx.newPage()
    const start=Date.now()
    await next.goto(base,{waitUntil:'domcontentloaded'})
    await next.waitForFunction(()=>{
      const v=document.querySelector('video')
      return !document.documentElement.classList.contains('film-loading')&&v.videoWidth===960&&
        v.buffered.length&&v.buffered.end(0)>23.9
    },null,{timeout:4000})
    assert.deepEqual(requests,[])
    console.log(valid?'Range resume':'Invalid range fallback','passed. Cached return with all media blocked in',Date.now()-start,'ms')
    await ctx.close()
  }
}finally{
  await browser.close()
  server.close()
}
