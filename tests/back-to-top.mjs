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
      Math.abs(document.querySelector('#spices').getBoundingClientRect().top-document.querySelector('.mast').offsetHeight)<1)
    // Let Chrome finish its native smooth scroll before the next gesture.
    await page.waitForTimeout(160)
  }
  const startRecording=()=>page.evaluate(()=>{
    window.intermediate=[]
    const v=document.querySelector('.film video')
    v.onseeking=()=>{
      if(v.currentTime>.05&&v.currentTime<23.9)window.intermediate.push(v.currentTime)
    }
  })
  async function checkHome(){
    await page.waitForFunction(()=>scrollY===0&&document.querySelector('.story.current')?.dataset.start==='0')
    await atFrame(0)
    await page.waitForTimeout(360)
    assert.deepEqual(await page.evaluate(()=>[
      scrollY,window.intermediate,document.querySelector('#nav [aria-current]')?.hash,
      document.querySelector('.film-pins').inert,document.querySelector('.stage').classList.contains('markets')
    ]),[0,[],'#home',true,false])
  }
  async function nav(hash){
    if(mobile)await page.locator('.menu').tap()
    await page.locator('#nav a[href="'+hash+'"]').click()
  }
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!document.documentElement.classList.contains('film-loading'))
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
      for(const y of [300,340,380,420])await send('touchMove',y)
      await send('touchEnd')
    }else await page.mouse.wheel(0,-115)
    await checkHome()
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
    await page.keyboard.press('End')
    await page.waitForFunction(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-1)
    await page.waitForTimeout(160)
    await atFrame(24)
    await startRecording()
    await page.keyboard.press('Home')
    await checkHome()
    assert.deepEqual(errors,[])
    console.log(mobile?'Touch':'Desktop','returned directly from spices and footer, replay, reverse and map passed')
  }finally{await page.close()}
}
try{
  await check(false)
  await check(true)
}finally{await browser.close();server?.close()}
