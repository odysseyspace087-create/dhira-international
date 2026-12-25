import {chromium} from 'playwright-core'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

process.chdir(dirname(fileURLToPath(import.meta.url)))
await mkdir('work',{recursive:true})
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1340,height:864}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(resolve('review.html')).href)
  const video=page.locator('video')
  const ready=()=>page.waitForFunction(()=>document.querySelector('video').readyState>=3&&!document.querySelector('video').seeking)
  const metadata=()=>video.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration])
  await ready()
  assert.deepEqual(await metadata(),[1920,1080,24])
  for(const stage of ['Harvest','Packing','Road','Loading','At sea','Markets']){
    const button=page.locator('nav button').filter({hasText:stage})
    const start=Number(await button.getAttribute('data-start'))
    await button.click()
    await page.waitForFunction(t=>document.querySelector('video').currentTime>=t+.12,start)
    await video.evaluate(v=>v.pause())
    await ready()
    assert.ok(await video.evaluate(v=>!v.error&&v.readyState>1))
  }
  await video.evaluate(v=>v.currentTime=16.85)
  await ready()
  await page.screenshot({path:'work/player.jpg'})
  await page.getByText('Square',{exact:true}).click()
  await ready()
  assert.deepEqual(await metadata(),[960,960,24])
  assert.ok(Math.abs(await video.evaluate(v=>v.currentTime)-16.85)<.1)
  await page.waitForTimeout(550)
  await page.screenshot({path:'work/player-square.jpg'})
  await page.setViewportSize({width:390,height:844})
  await video.evaluate(v=>v.currentTime=23.9)
  await ready()
  await page.waitForTimeout(550)
  await page.screenshot({path:'work/player-mobile.jpg'})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.getByText('Widescreen',{exact:true}).click()
  await ready()
  assert.ok(Math.abs(await video.evaluate(v=>v.currentTime)-23.9)<.1)
  await video.evaluate(v=>{v.src='output/Dhira-Journey-Web.mp4'})
  await ready()
  assert.deepEqual(await metadata(),[1280,720,24])
  for(const t of [7.85,11,23.95,.03,15.2,4.57]){
    await video.evaluate((v,t)=>v.currentTime=t,t)
    await ready()
    assert.ok(Math.abs(await video.evaluate(v=>v.currentTime)-t)<.05)
  }
  assert.deepEqual(errors,[])
  console.log('Verified 3 MP4s, 24 seconds each, local playback, 6 chapter links, switching formats in place and seeking forward and back.')
}finally{await browser.close()}
