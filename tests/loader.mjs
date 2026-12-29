import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

// Exercise native MP4 on the preview server and the segmented web build in dist.
const url=process.env.TEST_URL||'http://127.0.0.1:4173/'
const movie=/\/journey-(?!\w+-2160-)[\w-]+\.(?:mp4|m4s)$/
const segment=/\/journey-((?:wide|portrait)(?:-(?:540|1080|2160))?)-(\d+|stream)-[\w]+\.m4s$/
const portraitMovie=/\/journey-portrait[\w-]*\.(?:mp4|m4s)$/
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
  const web=await page.locator('script[src*="static/script-"]').count()>0
  if(web){
    assert.match(movies[0],segment)
    assert.match(movies[0],/journey-wide-/)
    assert.match(await page.locator('video:first-of-type').evaluate(v=>v.currentSrc),/^blob:/)
    // Let speculative loading settle while the visitor is reading the opening.
    await page.waitForLoadState('networkidle')
    assert.equal(movies.length,2,'The fast stream should use the intro and its continuation')
    assert.equal(movies[1].match(segment)?.[2],'stream')
    assert.equal(Number(movies[0].match(segment)?.[2]),0)
  }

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
  // Jump outside the opening buffer. Only the selected rendition may load.
  await page.evaluate(()=>scrollTo(0,document.querySelector('.journey').offsetHeight-innerHeight))
  await page.waitForFunction(()=>window.presentedTime>23.9)
  if(web){
    const parts=movies.map(src=>src.match(segment))
    assert.ok(parts.every(Boolean),'Healthy segmented playback should only request fragments')
    assert.equal(new Set(parts.map(match=>match[1])).size,1)
    assert.equal(Number(parts[0][2]),0)
    assert.equal(movies.length,2,'A completed stream must not refetch the last frame')
  }else{
    // A native reader may request multiple ranges from the same file.
    assert.equal(new Set(movies).size,1)
    assert.match(movies[0],/journey-wide.*\.mp4$/)
  }
  await page.close()

  if(web){
    const native=await open()
    let failures=0
    await native.route(segment,route=>{failures++;return route.abort()})
    await native.goto(url,{waitUntil:'domcontentloaded'})
    await native.locator('#film-loader').waitFor({state:'detached'})
    const player=await native.locator('video:first-of-type').evaluate(v=>[v.currentSrc,v.readyState])
    assert.ok(failures>0)
    assert.match(player[0],/journey-wide.*\.mp4$/)
    assert.ok(player[1]>=2,'A failed fragment should recover via the native MP4')
    await native.close()
  }

  // A rotation while the download is pending must retire the old variant.
  const rotate=await open({viewport:{width:390,height:844}})
  await rotate.addInitScript(()=>{
    const revoke=URL.revokeObjectURL
    window.revoked=[]
    URL.revokeObjectURL=url=>{window.revoked.push(url);revoke.call(URL,url)}
  })
  const portrait=Promise.withResolvers()
  await rotate.route(portraitMovie,async route=>{
    await portrait.promise
    await route.continue()
  },{times:1})
  await Promise.all([rotate.waitForRequest(portraitMovie),rotate.goto(url,{waitUntil:'domcontentloaded'})])
  const pendingURL=await rotate.locator('video:first-of-type').evaluate(v=>v.src)
  await rotate.setViewportSize({width:1024,height:768})
  try{await rotate.locator('#film-loader').waitFor({state:'detached'})}
  finally{portrait.resolve()}
  assert.equal(await rotate.locator('.journey video:first-of-type').evaluate(v=>v.videoWidth),1920)
  if(web){
    // A second rotation must retire the segmented player and its object URL.
    const objectURL=await rotate.locator('video:first-of-type').evaluate(v=>v.currentSrc)
    assert.match(objectURL,/^blob:/)
    assert.match(pendingURL,/^blob:/)
    assert(await rotate.evaluate(src=>window.revoked.includes(src),pendingURL))
    await rotate.setViewportSize({width:390,height:844})
    await rotate.waitForFunction(()=>{
      const v=document.querySelector('video')
      return v.currentSrc.startsWith('blob:')&&v.videoWidth===1080&&v.readyState>=2
    })
    const portraitURL=await rotate.locator('video:first-of-type').evaluate(v=>v.currentSrc)
    assert(await rotate.evaluate(src=>window.revoked.includes(src),objectURL))
    await rotate.emulateMedia({reducedMotion:'reduce'})
    await rotate.waitForFunction(()=>!document.querySelector('video').hasAttribute('src'))
    assert(await rotate.evaluate(src=>window.revoked.includes(src),portraitURL))
  }
  await rotate.close()

  // A slow connection should buffer the opening while deferring later scenes.
  const mobile=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  await mobile.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:2}))
  const session=await mobile.context().newCDPSession(mobile)
  await session.send('Network.enable')
  await session.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:100000})
  const sources=new Set()
  let mobileRequests=0
  mobile.on('request',r=>{
    if(!movie.test(r.url()))return
    mobileRequests++
    sources.add(r.url())
  })
  await mobile.goto(url,{waitUntil:'domcontentloaded'})
  const state=await (await mobile.waitForFunction(()=>{
    if(document.documentElement.classList.contains('film-loading'))return false
    const v=document.querySelector('video')
    return [v.videoWidth,v.videoHeight,v.buffered.length?v.buffered.end(0):0,v.duration,v.currentSrc]
  })).jsonValue()
  assert.deepEqual(state.slice(0,2),[540,960])
  if(web){
    assert.match(state[4],/^blob:/)
    // TimeRanges can round a segment boundary by a fraction of a frame.
    assert.ok(state[2]>=4.8-.01&&state[2]<=7.2+.01,'Expected 4.8–7.2s buffered at unlock: '+state[2])
    assert.equal(sources.size,1)
    for(const src of sources)assert.equal(src.match(segment)?.[1],'portrait-540')
    // The device should keep the same quality when switching to landscape.
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
    await mobile.waitForLoadState('networkidle')
    assert.equal(mobileRequests,1,'A compact video must not race a duplicate preload')
    sources.clear()
    await mobile.setViewportSize({width:844,height:390})
    await mobile.waitForFunction(()=>{
      const v=document.querySelector('video')
      return v.currentSrc.startsWith('blob:')&&v.videoWidth===960&&v.videoHeight===540&&v.readyState>=2
    })
    assert.ok(sources.size>0)
    for(const src of sources)assert.equal(src.match(segment)?.[1],'wide-540')
  }else{
    assert.ok(state[2]>=3&&state[2]<state[3],'Native mobile should buffer at least 3s and unlock before full download: '+state)
    assert.equal(sources.size,1)
    assert.match([...sources][0],/journey-portrait-540.*\.mp4$/)
  }
  await mobile.close()

  const direct=await open()
  let fetched=false
  direct.on('request',r=>{if(movie.test(r.url()))fetched=true})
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
    assert.equal(requests>0,!reduced,'Reduced motion should skip all film requests')
    await fallback.mouse.wheel(0,500)
    await fallback.waitForFunction(()=>scrollY>0)
    await fallback.close()
  }
  assert.deepEqual(errors,[])
  console.log(web?'Segmented preload and MP4 fallback':'Native preload',
    'passed with first wheel, rotation, low-end mobile, direct links, skipping, errors and reduced motion.')
}finally{await browser.close()}
