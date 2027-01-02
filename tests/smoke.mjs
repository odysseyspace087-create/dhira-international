import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {products} from '../js/content.js'

import {mkdir} from 'node:fs/promises'

process.env.PORT='4371'
const server=process.env.TEST_URL?null:await (await import('./http.mjs')).serve('dist',4371)
const url=process.env.TEST_URL||'http://127.0.0.1:4371/'
const offline=url.startsWith('file:')
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome',headless:true})
const starts=[0,1.81,4.25,8.75,11.3,15.4,19]
const duration=24
const videoSelector='.journey video:first-of-type'
const chapterSelector='.journey .story.current'
const navigation=[
  ['Home','#home'],['Export Markets','#markets'],['Our Spices','#spices'],
  ['About Us','#about'],['Contact','#quote']
]
async function checkChapter(page,index){
  const chapter=page.locator(chapterSelector)
  assert.equal(await chapter.count(),1)
  assert.equal(await chapter.getAttribute('data-start'),String(starts[index]))
}
async function checkFilm(page){
  const {width,height}=page.viewportSize()
  const size=width/height>=5/4?[1920,1080]:[1080,1920]
  const small=width<=760||width<=950&&height>=width
  const normal=small?Math.max(2850,4.35*height):Math.max(3500,5.35*height)
  const span=await page.locator('.journey').evaluate(r=>r.offsetHeight-r.querySelector('.stage').offsetHeight)
  assert.ok(Math.abs(span-normal/.70)<=1,'The full film should scroll at 0.70×')
  assert.equal(await page.locator('.journey input[type=range]').count(),0)
  // Wait out the asynchronous source swap when crossing the aspect breakpoint.
  await page.waitForFunction(([q,w,h])=>{
    const video=document.querySelector(q)
    return !document.documentElement.classList.contains('film-loading') &&
      video instanceof HTMLVideoElement && video.readyState>=2 && !video.seeking &&
      video.videoWidth===w && video.videoHeight===h
  },[videoSelector,...size],{timeout:10000})
  const [w,h,seconds]=await page.locator(videoSelector).evaluate(v=>[v.videoWidth,v.videoHeight,v.duration])
  assert.deepEqual([w,h],size)
  assert(Math.abs(seconds-duration)<.06,'The film should run for 24 seconds')
  assert.equal(await page.locator('.journey .story').count(),starts.length)
  const issues=await page.evaluate(()=>{
    const issues=[]
    const mast=document.querySelector('.mast')
    if(getComputedStyle(mast).position!=='fixed'||Math.abs(mast.getBoundingClientRect().top)>1)issues.push('fixed header')
    if(document.querySelector('.journey').offsetTop!==0)issues.push('journey start')
    // The film may extend past the stage on either axis to preserve its aspect.
    for(const selector of ['.stage','.film','.journey video']){
      const el=document.querySelector(selector),r=el.getBoundingClientRect()
      if(r.left>1||r.top>1||r.right<innerWidth-1||r.bottom<innerHeight-1)
        issues.push([selector,'incomplete viewport coverage',r.toJSON()])
      if(selector==='.stage'&&(Math.abs(r.height-innerHeight)>1||Math.abs(r.width-innerWidth)>1))
        issues.push('stage size')
      if(selector==='.journey video' && getComputedStyle(el).objectFit==='contain' &&
         (Math.min(r.width/el.videoWidth,r.height/el.videoHeight)*el.videoWidth<innerWidth-1 ||
          Math.min(r.width/el.videoWidth,r.height/el.videoHeight)*el.videoHeight<innerHeight-1))
        issues.push('letterboxing')
    }
    return issues
  })
  assert.deepEqual(issues,[],`Full-screen movie at ${width}x${height}`)
}
async function seekChapter(page,time,index){
  await page.evaluate(p=>{
    const rail=document.querySelector('.journey'),stage=document.querySelector('.stage')
    scrollTo({top:rail.offsetTop+p*(rail.offsetHeight-stage.offsetHeight),behavior:'instant'})
  },time/duration)
  // currentTime updates before a seek has actually decoded the requested frame.
  await page.waitForFunction(([time,index])=>{
    const video=document.querySelector('.journey video')
    const story=document.querySelectorAll('.journey .story')[index]
    return !video.seeking && video.readyState>=2 && Math.abs(video.currentTime-time)<.1
      && story.classList.contains('current') && !story.inert
  },[time,index],{timeout:3000})
  await checkChapter(page,index)
}
const failures=[]
const submissions=[]
const watch=async page=>{
  page.on('pageerror',e=>failures.push(e.message))
  page.on('console',m=>{if(m.type()==='error') failures.push(m.text())})
  // Never submit test buyer details to a real inbox, even with TEST_URL set.
  await page.route('**/api/business',route=>{
    if(route.request().method()==='GET')
      return route.fulfill({json:products.map(p=>({kind:'products',data:{...p,image:p.id}}))})
    const payload=route.request().postDataJSON()
    if(payload.op!=='submit')return route.fulfill({json:{}})
    submissions.push(payload.data)
    return route.fulfill({status:201,json:{ref:'DHI-ENQ-SMOKE'}})
  })
}
const snap=(page,name)=>page.screenshot({path:'tests/screens/'+name+'.jpg',quality:90})
await mkdir('tests/screens',{recursive:true})
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  await watch(page)
  await page.goto(url)
  await checkFilm(page)
  assert.deepEqual(await page.locator('#nav a').evaluateAll(links=>links.map(a=>[a.textContent.trim(),a.hash])),navigation)
  assert.deepEqual(await page.locator('main > section').evaluateAll(sections=>
    sections.map(s=>s.matches('.journey')?'#home':'#'+s.id)),navigation.map(([,hash])=>hash))
  assert.equal(await page.locator('.mast-inner > .menu + #nav').count(),1)
  assert.equal(await page.locator('.mast .btn,.journey .story[data-start="0"] [href="#quote"],.steps,.destinations button').count(),0)
  assert.equal(await page.locator('.stories .story:nth-child(-n+6) :is(a,button)').count(),0)
  for(const [width,height] of [[360,740],[390,844],[430,932],[768,1024],[836,732],[999,800],[1000,800],[1024,768],[1366,768],[1440,900]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(350)
    await checkFilm(page)
    const issues=await page.evaluate(()=>{
      const issues=[]
      const bounds=q=>document.querySelector(q).getBoundingClientRect()
      if(document.documentElement.scrollWidth>innerWidth)issues.push('overflow')
      const mobile=bounds('.menu').width>0
      const first=bounds(mobile?'.menu':'#nav a:first-child')
      const last=bounds(mobile?'.menu':'#nav a:last-child')
      if(first.left<bounds('.brand').right)issues.push('overlapping header')
      if(Math.abs(last.right-bounds('.mast-inner').right)>2)issues.push('navigation not right aligned')
      if(bounds('.story.current p').bottom>bounds('.stage-bottom').top)issues.push('story overlaps journey controls')
      if(bounds('h1').right>innerWidth)issues.push('heading')
      return issues
    })
    assert.deepEqual(issues,[],width+'px')
    console.log('Layout passed at',width)
  }
  const click=q=>page.locator(q).first().click({timeout:4000})
  const settle=()=>page.waitForTimeout(1200)
  // Rotate a tablet mid-journey, checking the decoded frame against the new
  // scroll span before another input could hide a stale source or caption.
  await seekChapter(page,5.8,2)
  for(const [width,height] of [[768,1024],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(350)
    await checkFilm(page)
    await page.waitForFunction(()=>{
      const rail=document.querySelector('.journey'),video=rail.querySelector('video')
      const seconds=24*(scrollY-rail.offsetTop)/(rail.offsetHeight-rail.querySelector('.stage').offsetHeight)
      return !video.seeking&&Math.abs(video.currentTime-seconds)<.1&&
        rail.querySelectorAll('.story')[2].classList.contains('current')
    },null,{timeout:4000})
    await checkChapter(page,2)
  }
  // Test both sides of each chapter change, including the return to frame 0.
  for(let i=0;i<starts.length;i++)await seekChapter(page,starts[i]+.35,i)
  for(let i=starts.length-1;i>=0;i--)await seekChapter(page,(starts[i+1]??duration)-.35,i)
  await seekChapter(page,0,0)
  console.log('Verified all seven chapters and decoded MP4 seeks in both directions.')
  await click('.play-journey')
  await page.waitForTimeout(850)
  assert.equal(await page.locator('.play-journey').getAttribute('aria-pressed'),'true')
  assert(await page.evaluate(()=>scrollY>0))
  await page.evaluate(()=>{
    const film=document.querySelector('.journey video')
    window.handoff=[(document.querySelector('.film-uhd:not([hidden])')||film).currentTime]
    film.addEventListener('seeked',()=>window.handoff.push(film.currentTime),{once:true})
  })
  await page.mouse.wheel(0,55)
  await page.waitForFunction(()=>window.handoff.length===2,null,{timeout:2500})
  const [before,after]=await page.evaluate(()=>window.handoff)
  assert(after>=before-.08,'Manual scrolling should resume at the displayed video time')
  assert.equal(await page.locator('.play-journey').getAttribute('aria-pressed'),'false')
  await click('#nav [href="#home"]')
  await settle()
  await checkChapter(page,0)
  for(let index=1;index<starts.length;index++){
    await click('.scroll-cue')
    await page.waitForFunction(start=>{
      const rail=document.querySelector('.journey')
      const video=rail.querySelector('video'), chapter=rail.querySelector('.story.current')
      return +chapter.dataset.start===start && !chapter.inert && !video.seeking &&
        Math.abs(video.currentTime-Number(chapter.dataset.stop))<.08
    },starts[index],{timeout:4000})
    await checkChapter(page,index)
  }
  // The form keeps the destination after leaving the map. The film must
  // hide both the selection ring and its label until the map is active again.
  const destinationName='Rotterdam, Netherlands'
  const rotterdam=page.locator('.film-pins .market[aria-label="'+destinationName+'"]')
  const destinationInput=page.locator('[name=destination]')
  await rotterdam.click({timeout:4000})
  await click(chapterSelector+' a[href="#quote"]')
  await settle()
  assert.equal(await page.locator('#nav [aria-current]').getAttribute('href'),'#quote')
  assert.equal(await destinationInput.inputValue(),destinationName)
  if(!offline)assert.equal(await page.locator('[name=country]').inputValue(),'Netherlands')
  await click('#nav a[href="#home"]')
  await settle()
  await checkChapter(page,0)
  assert.equal(await rotterdam.isVisible(),false,'Selected marker leaked onto Home')
  assert.equal(await rotterdam.locator('span').isVisible(),false,'Destination tooltip leaked onto Home')
  assert.equal(await destinationInput.inputValue(),destinationName)
  await seekChapter(page,6,2)
  assert.equal(await rotterdam.isVisible(),false,'Selected marker leaked onto the packing scene')
  await click('#nav a[href="#markets"]')
  await rotterdam.waitFor({state:'visible',timeout:4000})
  assert.equal(await rotterdam.getAttribute('aria-pressed'),'true')
  console.log('Rotterdam selection stayed in the form and appeared only on the map.')
  await page.locator('.film-pins.interactive .market').nth(0).click({timeout:4000})
  assert.equal(await page.locator('[name=destination]').inputValue(),'Dubai, UAE')
  await click('#nav a[href="#spices"]')
  await settle()
  await click('[data-filter=ground]')
  assert.equal(await page.locator('.products article:visible').count(),products.filter(p=>p.type==='ground').length)
  await click('[data-filter=all]')
  assert.equal(await page.locator('.products article:visible').count(),6)
  await snap(page,'products')
  await click('.products button')
  await settle()
  assert.equal(await page.locator('[name=product]').inputValue(),'Red Chilli')
  assert.equal(await page.locator('[name=destination]').inputValue(),'Dubai, UAE')
  await snap(page,'quote')
  if(!offline){
    const preferences=page.locator('.extras')
    await preferences.locator('summary').click()
    assert.equal(await preferences.locator('[name=country]').inputValue(),'UAE')
    const trap=preferences.locator('[name=website]')
    assert.equal(await trap.isVisible(),false)
    await preferences.locator('[name=packagingPreference]').focus()
    await trap.evaluate(input=>input.focus())
    assert.equal(await page.evaluate(()=>document.activeElement.name),'packagingPreference')
    await page.keyboard.press('Tab')
    const add=preferences.getByRole('button',{name:'Add another spice'})
    assert(await add.evaluate(button=>button===document.activeElement))
    await add.click()
    const spice=preferences.locator('.additional > div')
    await spice.locator('input').first().fill('Cumin')
    await spice.locator('input').last().fill('2')
    await add.click()
    await spice.last().getByRole('button',{name:'Remove'}).click()
    assert.equal(await spice.count(),1)
    await preferences.locator('summary').click()
  }
  assert.equal(await page.locator('#enquiry button[type=submit] span').textContent(),offline?'Copy Enquiry':'Send Enquiry')
  await click('button[type=submit]')
  assert(!await page.locator('dialog').isVisible())
  assert.equal(submissions.length,0)
  for(const [field,value] of Object.entries({name:'Test Buyer',company:'Example',email:'customer@example.org',quantity:'1000',message:'Please provide packaging details.'})){
    await page.locator('[name='+field+']').fill(value)
  }
  await click('button[type=submit]')
  if(offline){
    const copy=await page.locator('dialog[open] pre').textContent()
    for(const value of ['1000 kg','Red Chilli','Dubai, UAE','customer@example.org'])assert(copy.includes(value))
    assert.equal(submissions.length,0)
    await page.keyboard.press('Escape')
  }else{
    await page.locator('#enquiry .status:has-text("DHI-ENQ-SMOKE")').waitFor()
    assert(!await page.locator('dialog').isVisible())
    assert.equal(submissions.length,1)
    assert.equal(submissions[0].website,'')
    assert.equal(submissions[0].country,'UAE')
    assert.deepEqual(submissions[0].extra,[{product:'Cumin',quantity:'2',unit:'kg'}])
    assert.equal(await page.locator('.additional > div').count(),0)
    const {quantity,unit,product,destination,email}=submissions[0]
    assert.deepEqual([quantity,unit,product,destination,email],['1000','kg','Red Chilli','Dubai, UAE','customer@example.org'])
    assert.equal(await page.locator('.market[aria-pressed=true]').count(),0)
  }
  await click('#nav [href="#about"]')
  await settle()
  await snap(page,'about')
  await click('#nav [href="#home"]')
  await settle()
  await checkChapter(page,0)
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(500)
  await checkFilm(page)
  await click('.menu')
  await click('#nav [href="#markets"]')
  await settle()
  await page.locator('.film-pins.interactive .market').nth(1).click({timeout:4000})
  assert.equal(await page.locator('[name=destination]').inputValue(),'Bangladesh')
  if(!offline)assert.equal(await page.locator('[name=country]').inputValue(),'Bangladesh')
  assert.equal(await page.locator('[name=product]').inputValue(),offline?'Red Chilli':'')
  await snap(page,'mobile-market')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForTimeout(450)
  assert(await page.locator('.still-markets').isVisible())
  await click('.menu')
  await click('#nav [href="#markets"]')
  await snap(page,'mobile-static')
  await page.locator('#markets .map-labels .market').nth(0).click({timeout:4000})
  assert.equal(await page.locator('[name=destination]').inputValue(),'Dubai, UAE')
  const fallback=await browser.newPage({serviceWorkers:'block'})
  await watch(fallback)
  await fallback.goto(url+'#markets')
  await checkFilm(fallback)
  await fallback.waitForFunction(start=>document.querySelector('.journey .story.current')?.dataset.start===start,String(starts.at(-1)))
  await fallback.locator(videoSelector).dispatchEvent('error',{bubbles:false})
  await fallback.locator('html.still .still-markets').waitFor({state:'visible'})
  assert(!await fallback.locator('.play-journey').isVisible())
  await fallback.locator('#nav [href="#markets"]').click()
  await fallback.locator('#markets .map-labels .market').nth(1).click({timeout:4000})
  assert.equal(await fallback.locator('[name=destination]').inputValue(),'Bangladesh')
  await snap(fallback,'fallback-markets')
  assert.deepEqual(failures,[])
  console.log('Scene controls, navigation, filters, enquiry, mobile, reduced motion and video fallback passed.')
} finally {
  server?.close()
  await browser.close()
}
