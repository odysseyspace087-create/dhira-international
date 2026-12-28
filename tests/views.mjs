import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const out='tests/screens'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.TEST_CHANNEL||'chrome',headless:true})
try {
  const page=await browser.newPage()
  page.on('console',m=>console.log(m.type(),m.text().slice(0,160)))
  page.on('pageerror',e=>console.error(e))
  const url=process.env.TEST_URL||pathToFileURL(resolve('index.html')).href
  const widths=(process.argv.slice(2).length?process.argv.slice(2):['1440x900','390x844','1280x720'])
  for (const size of widths) {
    const [width,height] = size.split('x').map(Number)
    await page.setViewportSize({width,height})
    await page.goto(url)
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForFunction(()=>{
      if(document.documentElement.classList.contains('film-loading'))return false
      if(document.documentElement.classList.contains('still'))return true
      const v=document.querySelector('.journey video')
      if(!v||v.readyState<2||v.seeking)return false
      const [w,h]=innerWidth/innerHeight>=5/4?[v.videoWidth,v.videoHeight]:[v.videoHeight,v.videoWidth]
      return [540,720,1080,2160].includes(h)&&w*9===h*16
    })
    await page.evaluate(()=>{
      const video=document.querySelector('.journey video')
      window.presentedTime=video.currentTime
      function onFrame(_,frame){
        window.presentedTime=frame.mediaTime
        video.requestVideoFrameCallback(onFrame)
      }
      video.requestVideoFrameCallback?.(onFrame)
    })
    const frames=process.env.FRAMES?.split(',').map(Number)||
      [0,.125,.25,.33,.417,.55,.71,.9,.99]
    for(const rate of frames){
      console.log(size,rate,await page.evaluate(rate=>{
        const rail=document.querySelector('.journey'),stage=rail.querySelector('.stage')
        const travel=rail.offsetHeight-stage.offsetHeight
        const movie=document.querySelector('.journey video')
        scrollTo({top:rail.offsetTop+rate*travel,behavior:'instant'})
        return [document.documentElement.scrollWidth,innerWidth,travel,movie.videoWidth,movie.videoHeight]
      },rate))
      await page.waitForFunction(rate=>{
        if(document.documentElement.classList.contains('still'))return true
        const v=document.querySelector('.journey video')
        const time=v.requestVideoFrameCallback?window.presentedTime:v.currentTime
        return v.readyState>=2&&!v.seeking&&Math.abs(time-rate*24)<.1
      },rate,{timeout:3000})
      // Let the chapter title finish its independent CSS transition.
      await page.waitForTimeout(460)
      await page.screenshot({path:out+'/'+size+'-'+rate+'.jpg',quality:90})
    }
  }
} finally {await browser.close()}
