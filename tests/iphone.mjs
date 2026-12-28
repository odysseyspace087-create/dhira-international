// Exercise the native player using the built site, with real MP4 decoding.
// TEST_ENGINE=webkit also runs this on WebKit hosts with H.264 support.
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {serve} from './http.mjs'

const browser=await (process.env.TEST_ENGINE==='webkit'
  ?webkit.launch()
  :chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'}))
const server=await serve()
const url='http://127.0.0.1:'+server.address().port+'/'
try{
  for(const block of [false,true]){
    const page=await browser.newPage({...devices['iPhone 13'],reducedMotion:'no-preference'})
    page.setDefaultTimeout(10000)
    const errors=[],movies=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(/\.(mp4|m4s)$/.test(r.url()))movies.push(r.url())})
    await page.addInitScript(block=>{
      const prototype=HTMLVideoElement.prototype,play=prototype.play
      let gesture=false
      document.addEventListener('click',()=>{gesture=true},true)
      window.starts=[]
      prototype.play=function(){
        window.starts.push([this.muted,this.defaultMuted,this.playsInline,gesture])
        if(block&&!gesture)return Promise.reject(new DOMException('Gesture required','NotAllowedError'))
        return play.call(this)
      }
      // Emulate a suspended native preloader that has decoded its first
      // frame but reports neither the normal opening reserve nor idle.
      if(block)Object.defineProperties(prototype,{
        networkState:{get(){return this.NETWORK_LOADING}},
        buffered:{get(){return {length:1,start:()=>0,end:()=>.2}}}
      })
      // Some iOS versions omit compositor callbacks after a paused seek.
      // Captions and pins must still reach their destination.
      const request=prototype.requestVideoFrameCallback
      if(request)prototype.requestVideoFrameCallback=function(callback){
        return this.paused?0:request.call(this,callback)
      }
    },block)
    await page.goto(url,{waitUntil:'domcontentloaded'})
    const video=page.locator('.film video')
    if(block){
      const enable=page.getByRole('button',{name:'Enable animation'})
      await enable.waitFor()
      assert(!await page.locator('.loader-status').isVisible())
      await enable.tap()
      assert.deepEqual(await page.evaluate(()=>window.starts[1]),[true,true,true,true])
    }
    await page.locator('#film-loader').waitFor({state:'detached'})
    assert.deepEqual(await page.evaluate(()=>window.starts[0]),[true,true,true,false])
    assert(await video.evaluate(v=>v.readyState>=2&&!v.seeking&&v.paused&&v.currentTime<.1))
    assert(movies.length&&movies.every(src=>/\/journey-portrait-[\w-]+\.mp4$/.test(src)),
      'Only the native portrait MP4 should be requested')

    async function seek(time,chapter){
      await page.evaluate(time=>{
        const rail=document.querySelector('.journey'),stage=document.querySelector('.stage')
        scrollTo(0,rail.offsetTop+(rail.offsetHeight-stage.offsetHeight)*time/24)
      },time)
      await page.waitForFunction(time=>{
        const v=document.querySelector('.film video')
        return v.readyState>=2&&v.paused&&!v.seeking&&Math.abs(v.currentTime-time)<.06
      },time)
      await page.locator('.story.current[data-start="'+chapter+'"]').first().waitFor()
      // Sample decoded pixels to catch a frozen poster with a moving clock.
      return video.evaluate(v=>{
        const c=document.createElement('canvas')
        c.width=c.height=8
        c.getContext('2d').drawImage(v,0,0,8,8)
        return c.toDataURL()
      })
    }
    const harvest=await seek(2.7,'1.81')
    const world=await seek(23.45,'19')
    assert.notEqual(world,harvest)
    await page.locator('.film-pins.interactive').waitFor({state:'attached'})
    assert.notEqual(await seek(5,'4.25'),world)
    assert.equal(await page.locator('.film-pins.interactive').count(),0)
    await page.locator('.play-journey').tap()
    await page.waitForFunction(()=>document.querySelector('.film video').currentTime>5.25)
    await page.locator('.play-journey').tap()
    assert(await video.evaluate(v=>v.paused))
    await page.setViewportSize({width:844,height:390})
    await page.waitForFunction(()=>{
      const v=document.querySelector('.film video')
      return /journey-wide-/.test(v.currentSrc)&&v.readyState>=2&&!v.seeking&&v.paused&&v.currentTime>4
    })
    assert(movies.every(src=>src.endsWith('.mp4')),'Rotation must stay on native video')
    if(block){
      // A direct link bypasses the loader. A denied play() must not keep
      // the first frame on screen if the player can already seek.
      await page.goto(url+'?direct#markets')
      await page.waitForFunction(()=>{
        const v=document.querySelector('.film video')
        return v.paused&&!v.seeking&&v.currentTime>23
      })
      await page.locator('.film-pins.interactive').waitFor({state:'attached'})
      assert.deepEqual(await page.evaluate(()=>window.starts[0]),[true,true,true,false])
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log('iPhone native video, forward/reverse scrubbing and Play passed with',
      block?'autoplay blocked and gesture recovery.':'muted startup.')
  }
  const still=await browser.newPage({...devices['iPhone 13'],reducedMotion:'reduce'})
  const movies=[]
  still.on('request',r=>{if(/\.(mp4|m4s)$/.test(r.url()))movies.push(r.url())})
  await still.goto(url)
  const enable=still.getByRole('button',{name:'Enable animation'})
  await enable.waitFor()
  assert.equal(movies.length,0)
  await enable.tap()
  await still.waitForFunction(()=>{
    const v=document.querySelector('.film video')
    return !document.documentElement.classList.contains('still')&&v.paused&&v.readyState>=2
  })
  await still.locator('.menu').tap()
  await still.locator('#nav a[href="#markets"]').tap()
  await still.locator('.film-pins.interactive').waitFor()
  assert(movies.length&&movies.every(src=>src.endsWith('.mp4')))
  console.log('Reduced motion used no video until the visitor explicitly enabled it.')
}finally{
  await browser.close()
  server.close()
}
