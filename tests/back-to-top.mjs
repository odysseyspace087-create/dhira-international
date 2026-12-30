// Check the intermediate seeks as well as the final position. A smooth
// scroll through every scene would also finish on frame zero.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {serve} from './http.mjs'

const server=process.env.TEST_URL?null:await serve()
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
async function check(mobile){
  const page=await browser.newPage({
    viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    isMobile:mobile,hasTouch:mobile
  })
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  if(server)await page.route('**/api/business*',r=>r.fulfill({json:[]}))
  const move=seconds=>page.evaluate(t=>{
    const film=document.querySelector('.journey')
    scrollTo(0,film.offsetTop+(film.offsetHeight-film.querySelector('.stage').offsetHeight)*t/24)
  },seconds)
  const atFrame=seconds=>page.waitForFunction(t=>{
    const v=document.querySelector('.film video')
    return v.readyState>=2&&!v.seeking&&v.paused&&Math.abs(v.currentTime-t)<.06
  },seconds)
  async function atSpices(){
    await page.waitForFunction(()=>
      Math.abs(document.querySelector('#spices').getBoundingClientRect().top-
        document.querySelector('.mast').offsetHeight-document.querySelector('.price-strip').offsetHeight)<1)
    // Let Chrome finish its native smooth scroll before the next gesture.
    await page.waitForTimeout(160)
  }
  const startRecording=()=>page.evaluate(()=>{
    window.intermediate=[]
    window.positions=[]
    window.onscroll=()=>window.positions.push(scrollY)
    const v=document.querySelector('.film video')
    v.onseeking=()=>{
      if(v.currentTime>.05&&v.currentTime<23.9)window.intermediate.push(v.currentTime)
    }
  })
  async function checkHome(fromMap=false){
    await page.waitForFunction(()=>scrollY===0&&document.querySelector('.story.current')?.dataset.start==='0')
    await atFrame(0)
    await page.waitForTimeout(600)
    if(fromMap)assert.deepEqual(await page.evaluate(()=>[
      !!document.querySelector('.map-still'),window.intermediate.filter(t=>Math.abs(t-23.45)>.06)
    ]),[false,[]])
    assert.deepEqual(await page.evaluate(()=>[
      scrollY,document.querySelector('#nav [aria-current]')?.hash,
      document.querySelector('.film-pins').inert,document.querySelector('.stage').classList.contains('markets')
    ]),[0,'#home',true,false])
    if(!fromMap)assert.deepEqual(await page.evaluate(()=>window.intermediate),[])
  }
  async function checkReturn(){
    await page.waitForFunction(()=>document.querySelector('.journey.returning .film .map-still')?.naturalWidth>0)
    // The map stays in front even when the decoder is ready at frame zero.
    await atFrame(0)
    for(const part of [.83,.4,.12]){
      await page.evaluate(ratio=>{
        const rail=document.querySelector('.journey')
        scrollTo(0,rail.offsetTop+(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)*ratio)
      },part)
      await page.waitForTimeout(180)
      assert.deepEqual(await page.evaluate(()=>[
        document.querySelector('.story.current').dataset.start,
        document.querySelector('#nav [aria-current]')?.hash,
        document.querySelector('.film-pins').inert,
        document.querySelector('.film video').paused,
        document.querySelector('.film video').currentTime<.06,
        getComputedStyle(document.querySelector('.film>.map-still')).opacity
      ]),['19','#markets',false,true,true,'1'])
    }
    await page.evaluate(()=>scrollTo(0,0))
    await page.waitForFunction(()=>{
      const outgoing=document.querySelector('.stage>.map-still')
      return outgoing&&+getComputedStyle(outgoing).opacity<1&&+getComputedStyle(outgoing).opacity>0
    })
    await checkHome(true)
  }
  async function nav(hash){
    if(mobile)await page.locator('.menu').tap()
    await page.locator('#nav a[href="'+hash+'"]').click()
  }
  async function checkLink(hash){
    const before=await page.evaluate(()=>document.querySelector('.film video').currentTime)
    await startRecording()
    await nav(hash)
    await page.waitForFunction(hash=>{
      const y=document.querySelector(hash).getBoundingClientRect().top
      const offset=document.querySelector('.mast').offsetHeight+document.querySelector('.price-strip').offsetHeight
      return Math.abs(y-offset)<1||
        scrollY+innerHeight>=document.documentElement.scrollHeight-1
    },hash)
    await page.waitForTimeout(160)
    const result=await page.evaluate(()=>({
      seeks:window.intermediate,position:document.querySelector('.film video').currentTime,
      steps:new Set(window.positions).size,link:document.querySelector('#nav [aria-current]')?.hash
    }))
    assert.equal(result.link,hash)
    assert(result.steps>2,'Expected a smooth page scroll to '+hash)
    assert.deepEqual(result.seeks,[],'Header navigation should not scrub the movie')
    assert(Math.abs(result.position-before)<.04,'Frame changed on the way to '+hash)
  }
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!document.documentElement.classList.contains('film-loading'))
    await atFrame(0)
    await checkLink('#spices')
    await page.mouse.wheel(0,-80)
    await page.waitForSelector('.journey.returning')
    await page.mouse.wheel(0,80)
    await atSpices()
    await page.waitForSelector('.journey.returning',{state:'detached'})
    await page.mouse.wheel(0,-80)
    await checkReturn()
    await move(7)
    await atFrame(7)
    await checkLink('#about')
    await nav('#home')
    await checkHome()
    await checkLink('#quote')
    await nav('#home')
    await checkHome()
    await startRecording()
    await nav('#markets')
    await atFrame(23.45)
    const mapSeeks=await page.evaluate(()=>window.intermediate)
    assert(mapSeeks.every(t=>Math.abs(t-23.45)<.06),'Unexpected intermediate scenes on map link')
    await nav('#home')
    await atFrame(0)
    console.log(mobile?'Touch':'Desktop','header skipped the film and scrolled smoothly to each section')
    await move(24)
    await atFrame(24)
    if(mobile)await page.locator('.scroll-cue').tap()
    else await page.mouse.wheel(0,await page.evaluate(()=>innerHeight-document.querySelector('.mast').offsetHeight))
    await atSpices()
    await startRecording()
    if(mobile){
      const session=await page.context().newCDPSession(page)
      const send=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:185,y}]:[]})
      await send('touchStart',280)
      for(const y of [300,325,350,375,400,420]){
        await send('touchMove',y)
        await page.waitForTimeout(24)
      }
      // Release at rest so fling inertia cannot interfere with the next scroll.
      await page.waitForTimeout(150)
      await send('touchEnd')
    }else await page.mouse.wheel(0,-115)
    await checkReturn()
    // A second pass can still scrub both ways inside the film.
    await move(12)
    await atFrame(12)
    await move(7)
    await atFrame(7)
    await page.evaluate(()=>scrollTo(0,document.body.scrollHeight))
    await atFrame(24)
    await startRecording()
    await page.getByRole('link',{name:'Back to top'}).click()
    await checkHome()
    await page.evaluate(()=>scrollTo(0,document.body.scrollHeight))
    await atFrame(24)
    await nav('#spices')
    await atSpices()
    await nav('#markets')
    await atFrame(23.45)
    await page.waitForSelector('.film-pins.interactive')
    // The map is ready before the smooth scroll from the catalogue ends.
    await page.waitForFunction(()=>{
      const rail=document.querySelector('.journey')
      const span=rail.offsetHeight-rail.querySelector('.stage').offsetHeight
      return Math.abs(scrollY-rail.offsetTop-span*23.45/24)<1
    })
    await page.waitForTimeout(160)
    await page.keyboard.press('End')
    await page.waitForFunction(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-1)
    await page.waitForTimeout(160)
    await atFrame(24)
    await startRecording()
    await page.keyboard.press('Home')
    await checkHome(true)
    // The spices heading can be visible before the header highlights it.
    await move(24)
    await atFrame(24)
    await page.evaluate(()=>scrollBy(0,innerHeight*.32))
    await page.waitForFunction(()=>document.querySelector('#spices h2').getBoundingClientRect().top<innerHeight)
    await startRecording()
    await page.mouse.wheel(0,-65)
    await checkReturn()
    if(server){
      await page.goto(url+'?direct#spices')
      await atSpices()
      assert(await page.evaluate(()=>!!document.querySelector('.film video').poster))
      await startRecording()
      await page.mouse.wheel(0,-80)
      await checkReturn()
    }
    assert.deepEqual(errors,[])
    console.log(mobile?'Touch':'Desktop','map hold, opening fade, footer shortcut, replay and reverse passed')
  }finally{await page.close()}
}
try{
  await check(false)
  await check(true)
}finally{await browser.close();server?.close()}
