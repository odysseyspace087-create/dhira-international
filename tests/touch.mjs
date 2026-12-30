import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {markets} from '../js/content.js'
import {pinPosition} from '../js/world.js'

const url=process.env.TEST_URL||pathToFileURL(resolve('index.html')).href
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const session=await page.context().newCDPSession(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  await page.waitForFunction(()=>{
    const video=document.querySelector('.journey video')
    return !document.documentElement.classList.contains('film-loading')&&video?.readyState>=2&&!video.seeking
  })
  assert.deepEqual(await page.locator('.journey video:first-of-type').evaluate(v=>[v.videoWidth,v.videoHeight]),[720,1280])
  async function drag(y,delta){
    const send=(type,pos)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:pos?[{x:194,y:pos}]:[]})
    await send('touchStart',y)
    for(let i=1;i<=18;i++){
      await send('touchMove',Math.round(y+delta*i/18))
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(140)
    await send('touchEnd')
    await page.waitForTimeout(700)
    const state=await page.evaluate(()=>{
      const rail=document.querySelector('.journey'), stage=document.querySelector('.stage')
      const seconds=24*(scrollY-rail.offsetTop)/(rail.offsetHeight-stage.offsetHeight)
      const video=rail.querySelector('video')
      const last=[...rail.querySelectorAll('.story')].filter(s=>+s.dataset.start<=video.currentTime).at(-1)
      return [video.currentTime,seconds,last.classList.contains('current'),video.paused,video.seeking]
    })
    assert.ok(Math.abs(state[0]-state[1])<.07,'Seek mismatch '+state)
    assert.deepEqual(state.slice(2),[true,true,false])
    return state[0]
  }
  const forward=await drag(730,-530)
  assert.ok(forward>2)
  const reverse=await drag(178,397)
  assert.ok(reverse<forward-1)
  // Native swipes should dispatch the final target without a tail of
  // intermediate video seeks after the finger stops.
  const targets=await page.evaluate(async()=>{
    const video=document.querySelector('.film video')
    const rail=document.querySelector('.journey')
    const span=rail.offsetHeight-rail.querySelector('.stage').offsetHeight
    const targets=[]
    const record=()=>targets.push(video.currentTime)
    video.addEventListener('seeking',record)
    scrollTo(0,rail.offsetTop+span*6/24)
    await new Promise(resolve=>setTimeout(resolve,450))
    video.removeEventListener('seeking',record)
    return targets
  })
  assert(targets.length>0&&targets.every(t=>Math.abs(t-6)<.04),'Unexpected intermediate frames '+targets)
  await page.locator('.play-journey').tap()
  await page.waitForFunction(()=>!document.querySelector('.journey video').paused)
  assert.ok(await drag(710,-390)>reverse)
  assert.equal(await page.locator('.play-journey').getAttribute('aria-pressed'),'false')
  await page.locator('.menu').tap()
  await page.locator('#nav a[href="#markets"]').tap()
  await page.waitForSelector('.film-pins.interactive')
  await page.waitForTimeout(450)
  assert.equal(await page.locator('.journey .story.current').getAttribute('data-start'),'19')
  // Use the actual cropped picture rectangle, including its negative left or
  // top offset. Tap the rendered coordinates, independently of button layout.
  const box=await page.locator('.film').boundingBox()
  const {width,height}=page.viewportSize()
  assert(box.x<=1&&box.y<=1&&box.x+box.width>=width-1&&box.y+box.height>=height-1,'Film covers the screen')
  for(const place of markets){
    const [x,y]=pinPosition(place,true),market=place.name
    const tx=box.x+x*box.width,ty=box.y+y*box.height
    assert(tx>=0&&tx<width&&ty>=0&&ty<height,market+' marker visible')
    await page.touchscreen.tap(tx,ty)
    assert.equal(await page.locator('[name=destination]').inputValue(),market)
  }
  assert.deepEqual(errors,[])
  console.log('Touch scroll, reverse, interruption and all '+markets.length+' market targets passed.')
}finally{await browser.close()}
