import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serve } from './http.mjs'
import { products } from '../js/content.js'
import { loadPrices, priceSnapshot } from '../js/price-data.js'

const now=Date.now(), at=seconds=>new Date(now+seconds*1000).toISOString()
const sample=priceSnapshot(await loadPrices())
assert(sample.demo)
assert.deepEqual(sample.rows.map(row=>row.id),products.map(p=>p.id))
assert.deepEqual(sample.rows.map(row=>Math.sign(row.change)),[1,-1,0,1,-1,1])

const quote={id:'chilli',market:'Example mandi',pricePaise:10050,previousPaise:9900}
const feed={source:'Test provider',basis:'spot',unit:'kg',asOf:at(-60),validUntil:at(600),quotes:[quote]}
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
  assert.equal(await strip.getByRole('listitem').count(),6)
  assert.equal(await strip.locator('ul[aria-hidden=true]').count(),1)
  assert.equal(await page.locator('.products article').count(),6)
  for (const [index,product] of products.entries()) {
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
  assert.equal(await board.locator('tbody tr').count(),6)
  assert.match(await board.innerText(),/previous trading session/)
  assert.match(await board.locator('tbody tr').first().innerText(),/₹186.*₹182.*₹4/s)
  for(const width of [1366,1024,768,741,740,390,360,320]){
    await page.setViewportSize({width,height:844})
    assert(await strip.evaluate(el=>el.scrollWidth<=innerWidth&&
      el.querySelector('.price-window').clientWidth>180&&document.documentElement.scrollWidth<=innerWidth),
      'Layout at '+width)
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
