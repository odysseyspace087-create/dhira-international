// Compare the actual painted markers in each encoded MP4 with their
// clickable areas after the browser has cropped the film to the viewport.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {markets} from '../js/content.js'
import {serve} from './http.mjs'

const server=await serve()
const base='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
try{
  for(const compact of [false,true]){
    const page=await browser.newPage({serviceWorkers:'block'})
    await page.addInitScript(compact=>{
      Object.defineProperty(navigator,'hardwareConcurrency',{value:compact?2:8})
      Object.defineProperty(navigator,'deviceMemory',{value:8})
      Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:10}})
    },compact)
    await page.route('**/api/business',r=>r.fulfill({json:[]}))
    for(const [width,height] of [[390,844],[320,568],[430,932],[768,1024],[999,800],[1000,800],[1440,900],[1920,810],[844,390],[600,340]]){
      await page.setViewportSize({width,height})
      await page.goto(base+'?width='+width+'#markets')
      await page.waitForSelector('.film-pins.interactive')
      await page.waitForFunction(()=>{
        const v=document.querySelector('video')
        return v.readyState>=2&&!v.seeking&&v.currentTime>23.3
      },null,{timeout:6000}).catch(async error=>{
        console.error({width,height,compact},await page.locator('video').evaluate(v=>[v.videoWidth,v.readyState,v.currentTime,v.seeking]))
        throw error
      })
      assert.equal(await page.locator('video').evaluate(v=>Math.min(v.videoWidth,v.videoHeight)),compact?540:720)
      const actual=await page.evaluate(()=>{
        const v=document.querySelector('video')
        const frame=v.getBoundingClientRect()
        const c=document.createElement('canvas')
        c.width=v.videoWidth
        c.height=v.videoHeight
        const ctx=c.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(v,0,0)
        return [...document.querySelectorAll('.film-pins button')].map(button=>{
          const b=button.getBoundingClientRect()
          const x=b.x+b.width/2,y=b.y+b.height/2
          const i=Math.round((x-frame.x)/frame.width*c.width)
          const j=Math.round((y-frame.y)/frame.height*c.height)
          // The gold centre sits inside a wine-coloured ring.
          const pixels=ctx.getImageData(i-6,j-6,13,13).data
          let wine=0
          for(let k=0;k<pixels.length;k+=4){
            const [r,g,b]=pixels.subarray(k,k+3)
            if(r>g+32&&g<90&&b<100&&r>b+20)wine++
          }
          return {name:button.getAttribute('aria-label'),wine,
            clickable:document.elementFromPoint(x,y)?.closest('button')===button}
        })
      })
      assert.deepEqual(actual.map(p=>p.name),markets.map(p=>p.name))
      const issues=actual.filter(p=>!p.clickable||p.wine<4)
      assert.deepEqual(issues,[],width+'×'+height+' '+JSON.stringify(issues))
    }
    console.log('All map pins align with decoded pixels across 10 viewports at '+(compact?'540p':'720p'))
    await page.close()
  }
}finally{
  await browser.close()
  server.close()
}
