// Exercise the public form against in-memory fixtures only, including verification.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {products} from '../js/content.js'

const html=await readFile('index.html','utf8')
const {outputFiles:[bundle]}=await build({
  entryPoints:['js/enquiry.js'],bundle:true,write:false,format:'iife',globalName:'Enquiry',
  footer:{js:'Enquiry.makeEnquiry(()=>{},()=>{})'}
})
const rows=products.map(p=>({kind:'products',data:{...p,image:p.id}}))
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try {
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  page.setDefaultTimeout(5000)
  const requests=[],errors=[]
  let offline=false,respond
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url())
    if(url.hostname!=='enquiry.test')return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
    if(url.pathname==='/script.js')return route.fulfill({contentType:'text/javascript',body:bundle.text})
    if(url.pathname!=='/api/business')return route.abort()
    if(offline)return route.fulfill({status:503})
    if(request.method()==='GET')return route.fulfill({headers:{'X-Enquiry-Challenge':'test-key'},json:rows})
    const body=request.postDataJSON()
    if(body.op==='preview')return route.fulfill({json:{kind:'website',data:{section:'Footer',description:'Draft'}}})
    assert.equal(body.op,'submit')
    requests.push(body)
    return route.fulfill(await respond)
  })
  await page.addInitScript(()=>{
    window.turnstile={
      render(el,opts){
        window.verify=opts.callback
        el.textContent='Verification'
        return 'test-widget'
      },
      reset(){window.resets=(window.resets||0)+1}
    }
  })
  const origin='https://enquiry.test/'
  const form=page.locator('#enquiry')
  const send=form.locator('button[type=submit]')
  const status=text=>form.locator('.status').filter({hasText:text}).waitFor()
  async function fill(){
    for(const [name,value] of Object.entries({name:'Buyer',company:'Spices',email:'buyer@example.test',quantity:'25',destination:'Lisbon, Portugal'}))
      await form.locator('[name='+name+']').fill(value)
    await form.locator('[name=product]').selectOption('Red Chilli')
  }
  await page.goto(origin+'#quote')
  const destination=form.locator('[name=destination]')
  const country=form.locator('[name=country]')
  await form.locator('.extras summary').click()
  await destination.fill('Dubai, UAE')
  assert.equal(await country.inputValue(),'UAE')
  await destination.fill('Lisbon')
  assert.equal(await country.inputValue(),'')
  await country.fill('Portugal')
  await destination.fill('Rotterdam, Netherlands')
  assert.equal(await country.inputValue(),'Portugal')
  await country.fill('')
  await destination.fill('Singapore')
  assert.equal(await country.inputValue(),'')
  await form.evaluate(f=>f.reset())
  await destination.fill('  rotterdam, netherlands  ')
  assert.equal(await country.inputValue(),'Netherlands')
  await fill()
  assert.equal(await country.inputValue(),'')
  await country.fill('Portugal')
  await send.click()
  await status('Complete verification')
  assert.equal(requests.length,0)
  for(const result of ['rejected','unconfirmed','edited','sent']){
    await page.evaluate(()=>window.verify('verified'))
    let answer
    respond=new Promise(resolve=>{answer=resolve})
    await send.click()
    assert(await send.isDisabled())
    await form.evaluate(f=>f.requestSubmit())
    if(result==='edited')await form.locator('textarea').fill('A new enquiry')
    if(result==='rejected')answer({status:400,json:{error:'Check your quantity'}})
    else if(result==='unconfirmed')answer({json:{}})
    else answer({status:201,json:{ref:'DHI-ENQ-'+result}})
    const expected={rejected:'Check your quantity',unconfirmed:'Unable to confirm delivery'}
    await status(expected[result]||'DHI-ENQ-'+result)
    assert.equal(await form.locator('[name=name]').inputValue(),result==='sent'?'':'Buyer')
    assert.equal((await send.innerText()).trim(),'Send Enquiry')
    assert(!await page.locator('dialog').isVisible())
  }
  assert.equal(await page.evaluate(()=>window.resets),4)
  assert.equal(requests.length,4)
  assert(requests.every(x=>x.challenge==='verified'&&x.data.destination==='Lisbon, Portugal'))
  assert(requests.every(x=>x.data.country==='Portugal'&&x.data.website===''))
  assert.equal(await country.inputValue(),'')
  await destination.fill('Dubai, UAE')
  assert.equal(await country.inputValue(),'UAE')
  assert.equal(requests.at(-1).data.message,'A new enquiry')

  for(const draft of [true,false]){
    offline=!draft
    await page.goto(origin+(draft?'?preview=test':'')+'#quote')
    await fill()
    if(draft)assert.equal((await send.innerText()).trim(),'Copy Enquiry')
    await send.click()
    await page.locator('dialog[open]').waitFor()
    assert.match(await page.locator('dialog pre').textContent(),/Lisbon, Portugal/)
    assert.equal(requests.length,4)
  }
  assert.deepEqual(errors,[])
  console.log('Verified enquiry validation, duplicate protection, confirmation, retained edits, and copy-only fallback.')
} finally {
  await browser.close()
}
