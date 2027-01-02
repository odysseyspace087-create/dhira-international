import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serve } from './http.mjs'
import { products } from '../js/content.js'
import { loadPrices, priceSnapshot } from '../js/price-data.js'

const now=Date.now(), at=seconds=>new Date(now+seconds*1000).toISOString()
const data=await loadPrices()
const sample=priceSnapshot(data)
assert(sample.demo)
assert.equal(products.length,40)
assert.equal(data.quotes.length,products.length)
assert.deepEqual(sample.rows.map(row=>row.id),products.map(product=>product.id))
assert.deepEqual(new Set(sample.rows.map(row=>Math.sign(row.change))),new Set([-1,0,1]))
for(const row of sample.rows){
  assert(row.current>0&&row.previous>0,row.name)
  assert.equal(row.change,row.current-row.previous,row.name)
}

const quote={id:'chilli',market:'Example mandi',pricePaise:10050,previousPaise:9900}
const feed={source:'Test provider',basis:'spot',unit:'kg',asOf:at(-60),validUntil:at(600),quotes:[quote]}
const partial=priceSnapshot(feed)
assert.equal(partial.rows.length,products.length)
assert(partial.rows.slice(1).every(row=>row.current==null&&row.previous==null))
const override={pricePaise:9800,updatedAt:at(-15),expiresAt:at(120)}
const mapped=(row,clock=now)=>priceSnapshot({...feed,quotes:[row]},clock).rows[0]
assert.equal(mapped(quote).change,150)
assert.equal(mapped({...quote,override}).change,-100)
assert.equal(mapped({...quote,override},now+120000).change,150)
assert.equal(mapped({...quote,previousPaise:null}).change,null)
assert.equal(mapped({...quote,pricePaise:0}).current,null)
assert.equal(priceSnapshot({...feed,basis:'futures'}).rows[0].current,undefined)
for(const patch of [{asOf:at(10)},{validUntil:at(-1)},{source:''},{basis:'index'},{unit:'lb'},{quotes:null}])
  assert.equal(priceSnapshot({...feed,...patch}),null)

const server=process.env.TEST_URL?null:await serve()
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1366,height:768}})
  const errors=[],requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',req=>{if(req.url().includes('/api/spice-prices'))requests.push(req.url())})
  await page.route('**/api/business*',r=>r.fulfill({json:products.map(p=>({kind:'products',data:{...p,image:p.id}}))}))
  const strip=page.locator('.price-strip'),belt=strip.locator('.price-belt')
  const toggle=strip.locator('.price-motion'),expand=strip.locator('.price-expand')
  const board=strip.locator('#price-board')
  const x=()=>belt.evaluate(node=>node.getBoundingClientRect().x)
  const stable=async()=>{
    // A CSS pause takes effect on the next animation frame. Wait for that
    // frame before measuring so the last moving frame is not the baseline.
    await belt.evaluate(async node=>{
      await Promise.all(node.getAnimations().map(animation=>animation.ready))
      await new Promise(requestAnimationFrame)
    })
    assert(await belt.evaluate(node=>node.getAnimations().every(a=>a.playState==='paused')))
    const position=await x()
    await page.waitForTimeout(260)
    assert.equal(await x(),position)
  }
  const moving=async()=>{
    const position=await x()
    await page.waitForFunction(x=>Math.abs(document.querySelector('.price-belt').getBoundingClientRect().x-x)>2,position,{timeout:3000})
  }
  await page.goto(base+'#spices')
  await strip.waitFor()
  await page.waitForFunction(()=>Math.abs(document.querySelector('.price-strip').getBoundingClientRect().top-document.querySelector('.mast').offsetHeight)<2)
  assert.match(await strip.innerText(),/Sample spot prices/)
  assert.equal(await strip.getByRole('listitem').count(),products.length)
  assert.equal(await strip.locator('ul[aria-hidden=true]').count(),1)
  assert.equal(await page.locator('.products article').count(),products.length)
  for (const [index,product] of sample.rows.entries()) {
    const item=strip.getByRole('listitem').nth(index)
    assert((await item.textContent()).includes(product.name))
    assert.match(await item.textContent(),/₹[\d,]+\/kg/)
  }
  await page.mouse.move(5,5)
  await moving()
  await toggle.focus()
  await page.keyboard.press('Space')
  await stable()
  assert.equal(await toggle.getAttribute('aria-label'),'Play price ticker')
  await page.keyboard.press('Tab')
  assert(await expand.evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Enter')
  assert.equal(await expand.getAttribute('aria-expanded'),'true')
  assert.deepEqual(await board.locator('tbody th').allTextContents(),products.map(p=>p.name))
  const price=n=>'₹'+(n/100).toLocaleString('en-IN')
  assert.deepEqual(await board.locator('tbody tr').evaluateAll(rows=>rows.map(row=>
    [...row.cells].slice(1).map(cell=>cell.textContent))),
    sample.rows.map(row=>[price(row.current),price(row.previous),
      (row.change>0?'▲ +Up by ':row.change<0?'▼ −Down by ':'— Unchanged, ')+price(Math.abs(row.change))]))
  assert.match(await board.innerText(),/previous trading session/)
  assert.match(await board.locator('tbody tr').first().innerText(),/₹186.*₹182.*₹4/s)
  for(const width of [1366,1024,768,741,740,390,360,320]){
    await page.setViewportSize({width,height:844})
    assert(await strip.evaluate(el=>el.scrollWidth<=innerWidth&&
      el.querySelector('.price-window').clientWidth>180&&document.documentElement.scrollWidth<=innerWidth),
      'Layout at '+width)
    assert(await board.evaluate(el=>{
      el.scrollTop=el.scrollHeight
      const header=el.querySelector('thead th').getBoundingClientRect()
      const last=el.querySelector('tbody tr:last-child').getBoundingClientRect()
      const box=el.getBoundingClientRect()
      return el.scrollWidth<=el.clientWidth && Math.abs(header.top-box.top)<2 &&
        last.top>header.bottom && last.bottom<=box.bottom
    }),'All prices readable at '+width)
    const seconds=await belt.evaluate(el=>parseFloat(getComputedStyle(el).animationDuration))
    assert(Math.abs(seconds/products.length-55/6)<.01,'Reading time per price')
  }
  await page.keyboard.press('Escape')
  assert(!await board.isVisible())
  await toggle.click()
  await moving()
  await page.emulateMedia({reducedMotion:'reduce'})
  await strip.scrollIntoViewIfNeeded()
  await stable()
  await toggle.click()
  await moving()
  await toggle.click()
  await stable()
  await page.reload()
  await strip.waitFor()
  assert.equal(await toggle.getAttribute('aria-label'),'Play price ticker')
  await stable()
  assert.equal(requests.length,0)
  console.log('Sample prices, keyboard controls, movement, reduced motion and eight viewport widths passed.')

  // Exercise the native sticky boundary with different header and strip
  // heights, including a landscape phone with a taller footer than the page area.
  for(const [width,height] of [[1366,768],[390,844],[320,568],[667,375],[568,320]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>{
      const strip=document.querySelector('.price-strip')
      return parseFloat(getComputedStyle(strip).getPropertyValue('--price-height'))===strip.offsetHeight
    })
    const positions=await page.evaluate(async()=>{
      const box=selector=>document.querySelector(selector).getBoundingClientRect()
      const header=box('.mast').bottom
      const origin=scrollY+box('#spices').top-header-box('.price-strip').height
      const offset=async y=>{
        scrollTo({top:y,behavior:'instant'})
        await new Promise(requestAnimationFrame)
        return Math.round(box('.price-strip').top-header)
      }
      const results=[]
      for(const y of [origin-90,origin+1,origin+250,scrollY+box('#about').top,
          scrollY+box('#quote').top,document.body.scrollHeight,origin+90,origin+1,origin-90,0])
        results.push(await offset(y))
      return results
    })
    assert.deepEqual(positions.slice(0,-1),[90,0,0,0,0,0,0,0,90], 'Sticky transition at '+width)
    assert(positions.at(-1)>height,'Prices should be outside the home screen')
    await page.evaluate(()=>document.querySelector('#quote').scrollIntoView())
    await page.waitForFunction(()=>Math.abs(document.querySelector('#quote').getBoundingClientRect().top-
      document.querySelector('.price-strip').getBoundingClientRect().bottom)<2)
    const before=await page.evaluate(()=>scrollY)
    await expand.click()
    assert(await board.isVisible())
    assert(await board.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
    assert.equal(await page.evaluate(()=>scrollY),before)
    await page.keyboard.press('Tab')
    assert(await board.evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Escape')
    assert(!await board.isVisible())
    await expand.click()
    await page.locator('#enquiry [name=email]').focus()
    assert(!await board.isVisible())
  }
  console.log('Ticker pinned to the header through the footer, released above Our Spices, and cleared the quote form.')

  if(server){
    // Exercise the exact same bundle in feed mode with local, synthetic HTTP fixtures.
    await page.route(base+'*',async route=>{
      if(route.request().resourceType()!=='document')return route.continue()
      const res=await route.fetch()
      const html=(await res.text()).replace('class="price-strip"','class="price-strip" data-price-url="/api/spice-prices"')
      return route.fulfill({response:res,body:html})
    })
    let response
    await page.route('**/api/spice-prices',r=>r.fulfill(response))
    response={json:{...feed,basis:'futures',quotes:[{...quote,contract:'Sep 2027',override}]}}
    await page.reload()
    await strip.getByText('Futures prices',{exact:true}).waitFor()
    await expand.click()
    assert.match(await board.innerText(),/Test provider/)
    assert.match(await board.innerText(),/IST/)
    assert.match(await board.innerText(),/Manual override/)
    assert.match(await board.innerText(),/Sep 2027/)
    assert.match(await board.innerText(),/₹98/)
    assert.match(await board.innerText(),/Unavailable/)
    response={json:feed}
    await page.reload()
    await strip.getByText('Spot prices',{exact:true}).waitFor()
    await expand.click()
    assert.match(await board.innerText(),/₹100.5/)
    assert.doesNotMatch(await board.innerText(),/Manual override/)
    for(response of [{json:{...feed,validUntil:at(-1)}},{status:503,body:''}]){
      await page.reload()
      await strip.getByText('Prices unavailable').waitFor()
      assert.doesNotMatch(await strip.innerText(),/Sample|₹/)
      assert(!await toggle.isVisible())
    }
    console.log('Feed fixtures passed for spot, futures, manual override, expiry, reset, partial and unavailable data.')
  }
  assert.deepEqual(errors,[])
} finally {await browser.close();server?.close()}
