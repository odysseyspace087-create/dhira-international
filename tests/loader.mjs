import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

// Use the served site so the real MP4 response can be held or interrupted.
const url=process.env.TEST_URL||'http://127.0.0.1:4173/'
const movie='**/journey-*.mp4'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
const errors=[]
async function open(options){
  const page=await browser.newPage(options)
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message))
  return page
}
try{
  const page=await open()
  const release=Promise.withResolvers()
  const movies=[]
  await page.route(movie,async route=>{
    movies.push(route.request().url())
    await release.promise
    await route.continue()
  })
  try{
    await Promise.all([page.waitForRequest(movie),page.goto(url,{waitUntil:'domcontentloaded'})])
    await page.locator('html.film-loading #film-loader').waitFor()
    await page.mouse.wheel(0,600)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    assert.equal(await page.evaluate(()=>scrollY),0,'Scrolling should be locked during preload')
    assert(await page.locator('#film-loader').isVisible())
  }finally{release.resolve()}
  await page.locator('#film-loader').waitFor({state:'detached'})
  assert(await page.evaluate(()=>{
    const video=document.querySelector('.journey video')
    return !document.documentElement.classList.contains('film-loading')&&video.readyState>=2&&!video.seeking
  }),'The film should be ready when the loader leaves')

  // Verify the first real wheel gesture on a cold visit reaches the screen.
  await page.evaluate(()=>{
    const video=document.querySelector('.journey video')
    video.requestVideoFrameCallback(function frame(_,info){
      window.presentedTime=info.mediaTime
      video.requestVideoFrameCallback(frame)
    })
  })
  await page.mouse.wheel(0,600)
  await page.waitForFunction(()=>{
    const rail=document.querySelector('.journey')
    const time=24*(scrollY-rail.offsetTop)/(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)
    return time>0&&!rail.querySelector('video').seeking&&Math.abs(window.presentedTime-time)<.1
  })
  // A progressive reader may request another range from this same file.
  await page.evaluate(()=>scrollTo(0,document.querySelector('.journey').offsetHeight-innerHeight))
  await page.waitForFunction(()=>window.presentedTime>23.9)
  assert.equal(new Set(movies).size,1)
  assert.match(movies[0],/journey-wide.*\.mp4$/)
  await page.close()

  // A rotation while the download is pending must retire the old variant.
  const rotate=await open({viewport:{width:390,height:844}})
  await rotate.route('**/journey-portrait*.mp4',()=>{})
  await Promise.all([rotate.waitForRequest(movie),rotate.goto(url,{waitUntil:'domcontentloaded'})])
  await rotate.setViewportSize({width:1024,height:768})
  await rotate.locator('#film-loader').waitFor({state:'detached'})
  assert.equal(await rotate.locator('.journey video').evaluate(v=>v.videoWidth),1280)
  await rotate.close()

  // Exercise native range loading with the network slower than a full download.
  const mobile=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  await mobile.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:2}))
  const session=await mobile.context().newCDPSession(mobile)
  await session.send('Network.enable')
  await session.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:400000,uploadThroughput:100000})
  const sources=new Set()
  mobile.on('request',r=>{if(r.url().endsWith('.mp4'))sources.add(r.url())})
  await mobile.goto(url,{waitUntil:'domcontentloaded'})
  await mobile.waitForSelector('#film-loader',{state:'detached'})
  const state=await mobile.locator('video').evaluate(v=>[v.videoWidth,v.videoHeight,v.buffered.end(0),v.duration])
  assert.deepEqual(state.slice(0,2),[540,960])
  assert.ok(state[2]>0&&state[2]<state[3],'The film must unlock before the entire download')
  assert.equal(sources.size,1)
  await mobile.close()

  const direct=await open()
  let fetched=false
  direct.on('request',r=>{if(r.url().endsWith('.mp4'))fetched=true})
  await direct.goto(url+'#quote')
  await direct.waitForFunction(()=>scrollY>document.querySelector('.journey').offsetHeight)
  assert.equal(fetched,false,'A contact deep link should not fetch the film')
  await direct.locator('.brand').click()
  await direct.waitForFunction(()=>scrollY===0&&document.querySelector('video').readyState>=2)
  await direct.close()

  const slow=await open()
  await slow.route(movie,()=>{})
  await slow.goto(url,{waitUntil:'domcontentloaded'})
  await slow.getByRole('button',{name:'Continue without video'}).click()
  await slow.locator('html.still:not(.film-loading) .still-markets').waitFor()
  assert.equal(await slow.locator('.mast').evaluate(el=>el.inert),false)
  await slow.close()

  for(const reduced of [false,true]){
    const fallback=await open({reducedMotion:reduced?'reduce':'no-preference'})
    let requests=0
    await fallback.route(movie,route=>{requests++;return route.abort()})
    await fallback.goto(url)
    await fallback.locator('html.still:not(.film-loading) .still-markets').waitFor()
    assert.equal(await fallback.locator('#film-loader').isVisible(),false)
    assert.equal(requests>0,!reduced,'Reduced motion should skip the MP4 request')
    await fallback.mouse.wheel(0,500)
    await fallback.waitForFunction(()=>scrollY>0)
    await fallback.close()
  }
  assert.deepEqual(errors,[])
  console.log('Progressive preload, first wheel, rotation, low-end mobile, direct links, skipping, error and reduced motion passed.')
}finally{await browser.close()}
