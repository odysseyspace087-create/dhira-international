import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {products} from '../js/content.js'
import {serve} from './http.mjs'

const expected=products.map(p=>p.name)
assert.equal(new Set(expected).size,40)
const server=process.env.TEST_URL?null:await serve()
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/'
const offline=url.startsWith('file:')
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
await mkdir('tests/screens',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1366,height:900},serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/api/business*',route=>{
    if(route.request().method()!=='GET')return route.abort()
    if(!server)return route.continue()
    return route.fulfill({json:products.map(p=>({kind:'products',data:{...p,image:p.id}}))})
  })
  await page.goto(url+'#spices',{timeout:60000,waitUntil:'domcontentloaded'})
  if(!offline)await page.waitForSelector('#catalogue-data',{state:'attached'})
  const cards=page.locator('.products article:visible')
  const search=page.locator('.spice-search')
  const select=page.locator('#enquiry [name=product]')
  const next=page.getByRole('button',{name:'Next spices'})
  const snapshot=async name=>page.screenshot({path:'tests/screens/catalogue-'+name+'.jpg',quality:90})
  const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(await select.locator('option').evaluateAll(options=>options.slice(1,-1).map(o=>o.value).sort()),[...expected].sort())
  assert.equal(await page.locator('#spice-options option').count(),40)
  const seen=new Set()
  for(let start=0;start<40;start+=6){
    if(start)await next.click()
    assert.deepEqual(await cards.locator('h3').allTextContents(),expected.slice(start,start+6))
    const photos=await cards.locator('img').evaluateAll(images=>Promise.all(images.map(async img=>{
      img.loading='eager'
      await img.decode()
      return [img.currentSrc,img.naturalWidth]
    })))
    for(const [src,width] of photos){assert(width>=400);seen.add(src)}
    await fits()
    if(start===6||start===36)await snapshot(start)
  }
  assert.equal(seen.size,40)
  assert(await next.isDisabled())
  await page.locator('.spice-pagination button').first().click()
  assert.equal(await cards.first().locator('h3').textContent(),expected[0])
  assert(await page.evaluate(()=>document.querySelector('.spice-tools').getBoundingClientRect().top>=
    document.querySelector('.price-strip').getBoundingClientRect().bottom-1))
  for(const {name,localName} of products){
    for(const term of [localName,name]){
      await search.fill(' '+term.toUpperCase()+' ')
      assert((await cards.locator('h3').allTextContents()).includes(name),'Missing '+term)
    }
  }
  await search.fill('Til')
  assert.deepEqual(await cards.locator('h3').allTextContents(),['Sesame Seeds'])
  await search.fill('Elaichi')
  assert.deepEqual(await cards.locator('h3').allTextContents(),['Green Cardamom','Black Cardamom'])
  await page.locator('[data-filter=ground]').click()
  assert(await page.locator('.spice-empty').isVisible())
  await search.fill('')
  assert.deepEqual(await cards.locator('h3').allTextContents(),['Turmeric','Asafoetida','Dry Mango'])
  await page.locator('[data-filter=all]').click()
  for(const width of [836,390,320]){
    await page.setViewportSize({width,height:844})
    await page.evaluate(()=>document.querySelector('#spices').scrollIntoView({behavior:'instant'}))
    await page.waitForTimeout(240)
    await fits()
    await snapshot(width)
  }
  await page.locator('.spice-pagination button').last().click()
  assert.deepEqual(await cards.locator('h3').allTextContents(),expected.slice(-4))
  await page.getByRole('button',{name:'Previous spices'}).click()
  assert.deepEqual(await cards.locator('h3').allTextContents(),expected.slice(30,36))
  await page.locator('[data-filter=whole]').click()
  assert.deepEqual(await cards.locator('h3').allTextContents(),products.filter(p=>p.type==='whole').slice(0,6).map(p=>p.name))
  await search.fill('halim')
  await cards.locator('button').first().click()
  assert.equal(await select.inputValue(),'Garden Cress Seeds')
  if(!offline){
    await page.locator('.extras summary').click()
    await page.getByRole('button',{name:'Add another spice'}).click()
    const extra=page.getByLabel('Additional spice')
    assert.equal(await extra.evaluate(el=>el.list.options.length),40)
    await extra.fill('Saffron')
    await page.getByRole('button',{name:'Remove',exact:true}).click()
    assert.equal(await extra.count(),0)
  }
  await fits()
  assert.deepEqual(errors,[])
  console.log('All 40 photos, English and local searches, filters, seven catalogue pages, narrow layouts and quote choices passed.')
}finally{
  await browser.close()
  server?.close()
}
