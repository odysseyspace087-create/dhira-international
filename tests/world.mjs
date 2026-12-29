// Compare the actual painted markers in each encoded MP4 with their
// clickable areas after the browser has cropped the film to the viewport.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {markets} from '../js/content.js'
import {serve} from './http.mjs'

const server=await serve()
const base='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome'})
// CSS viewports at DPR 1, including desktop windows narrower than a phone.
const views=[
  [390,844],[320,568],[430,932],[768,1024],[999,800],[1000,800],
  [1440,900],[1920,810],[810,1440],[844,390],[600,340],
  [2560,1440],[1440,2560],[3072,1728],[1728,3072]
]
try{
  for(const compact of [false,true]){
    const page=await browser.newPage({serviceWorkers:'block',hasTouch:compact,isMobile:compact})
    await page.addInitScript(compact=>{
      Object.defineProperty(navigator,'hardwareConcurrency',{value:compact?2:12})
      Object.defineProperty(navigator,'deviceMemory',{value:8})
      Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',downlink:60}})
    },compact)
    await page.route('**/api/business',r=>r.fulfill({json:[]}))
    for(const [width,height] of views){
      await page.setViewportSize({width,height})
      await page.goto(base+'?width='+width+'#markets')
      await page.waitForSelector('.film-pins.interactive')
      await page.waitForFunction(()=>{
        const v=document.querySelector('video')
        return v.readyState>=2&&!v.seeking&&v.currentTime>23.3
      },null,{timeout:6000}).catch(async error=>{
        console.error({width,height,compact},await page.locator('video:first-of-type').evaluate(v=>[v.videoWidth,v.readyState,v.currentTime,v.seeking]))
        throw error
      })
      const short=compact?540:1080,long=short*16/9
      assert.deepEqual(await page.locator('video:first-of-type').evaluate(v=>[v.videoWidth,v.videoHeight]),
        width/height>=5/4?[long,short]:[short,long],width+'×'+height)
      const actual=await page.evaluate(()=>{
        const v=document.querySelector('video')
        const frame=v.getBoundingClientRect()
        const c=document.createElement('canvas')
        c.width=v.videoWidth
        c.height=v.videoHeight
        const ctx=c.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(v,0,0)
        // Sample the same area of the rendered marker at each resolution.
        // A 4K marker has a gold centre larger than the old 13px window.
        const scale=Math.max(1,Math.min(c.width,c.height)/720)
        const radius=Math.round(6*scale),side=2*radius+1
        return [...document.querySelectorAll('.film-pins button')].map(button=>{
          const b=button.getBoundingClientRect()
          const x=b.x+b.width/2,y=b.y+b.height/2
          const i=Math.round((x-frame.x)/frame.width*c.width)
          const j=Math.round((y-frame.y)/frame.height*c.height)
          // The gold centre sits inside a wine-coloured ring.
          const pixels=ctx.getImageData(i-radius,j-radius,side,side).data
          let wine=0
          for(let k=0;k<pixels.length;k+=4){
            const [r,g,b]=pixels.subarray(k,k+3)
            if(r>g+32&&g<90&&b<100&&r>b+20)wine++
          }
          return {name:button.getAttribute('aria-label'),wine:wine/(scale*scale),
            clickable:document.elementFromPoint(x,y)?.closest('button')===button}
        })
      })
      assert.deepEqual(actual.map(p=>p.name),markets.map(p=>p.name))
      const issues=actual.filter(p=>!p.clickable||p.wine<4)
      assert.deepEqual(issues,[],width+'×'+height+' '+JSON.stringify(issues))
    }
    console.log('All map pins align with decoded pixels across',views.length,'viewports at',compact?'540p':'1080p')
    await page.close()
  }
}finally{
  await browser.close()
  server.close()
}
