import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome',headless:true})
const url=process.env.TEST_URL||pathToFileURL(resolve('index.html')).href
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  // Exercise Full HD on the web and the standard embedded or file preview locally.
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{value:8})
    Object.defineProperty(navigator,'deviceMemory',{value:8})
    Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:24}})
  })
  await mkdir('tests/screens',{recursive:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  // A static test server has no catalogue API. Exercise the built-in catalogue.
  if(/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url))
    await page.route('**/api/business',route=>route.fulfill({json:[]}))
  await page.goto(url)
  await page.waitForFunction(()=>{
    const video=document.querySelector('.journey video')
    return !document.documentElement.classList.contains('film-loading')&&video?.readyState>=2&&!video.seeking
  })
  const web=await page.locator('script[src*="static/script-"]').count()>0
  assert.deepEqual(await page.locator('.journey video:first-of-type').evaluate(v=>[v.videoWidth,v.videoHeight]),web?[1920,1080]:[1280,720])
  const started=Date.now()
  await page.locator('.play-journey').click()
  const shots=[
    ['harvest',.65,'0'],['chilli',2.85,'1.81'],['packing',5.5,'4.25'],['seal',7.85,'4.25'],
    ['truck',9.65,'8.75'],['load',13.1,'11.3'],['voyage',16.7,'15.4'],['arrivals',22.9,'19']
  ]
  for(const [key,seconds,chapter] of shots) {
    await page.waitForFunction(seconds=>{
      const rail=document.querySelector('.journey'),stage=document.querySelector('.stage')
      const position=(scrollY-rail.offsetTop)/(rail.offsetHeight-stage.offsetHeight)
      return position*24>=seconds && rail.querySelector('video').currentTime>=seconds-.15
    },seconds,{timeout:13000})
    assert.equal(await page.locator('.journey .story.current').getAttribute('data-start'),chapter,key)
    assert.equal(await page.locator('.play-journey').getAttribute('aria-pressed'),'true')
    await page.screenshot({path:'tests/screens/guided-'+key+'.jpg',quality:93})
  }
  await page.locator('.play-journey[aria-pressed="false"]').waitFor({timeout:5000})
  await page.waitForFunction(()=>{
    const v=document.querySelector('.journey video')
    return v.paused && !v.seeking && v.currentTime>23.7
  },null,{timeout:3000})
  assert.equal(await page.locator('.journey .story.current').getAttribute('data-start'),'19')
  assert.deepEqual(errors,[])
  console.log('Verified all seven chapters and automatic stop in',((Date.now()-started)/1000).toFixed(1),'seconds.')
}finally{await browser.close()}
