import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises'
import {resolve,dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import sharp from 'sharp'

process.chdir(dirname(fileURLToPath(import.meta.url)))
const {W='896',H='504',TIMES='',START='0',END='24',FPS='30',PASS='test',MSAA='4'}=process.env
const w=+W,h=+H,outDir='work/'+PASS
await mkdir(outDir,{recursive:true})
// Film-only adaptations of Dhira's existing models. Never modify the live site.
const filmImports={name:'film-models',setup(builder){
  builder.onLoad({filter:/[\\/]js[\\/]packing\.js$/},async({path})=>{
    let contents=await readFile(path,'utf8')
    contents=contents.replace(/function podGeometry[\s\S]*?(?=function makeChillies)/,"import {podGeometry,chilliMaterial} from '../film/pepper'\n")
      .replace(/const skin=new T.MeshStandardMaterial[^\n]*/,'const skin=chilliMaterial()')
      .replace('step=clamp(p,.12','step=clamp(p,.052')
      .replace('const bump=.068','const r=Math.max(0,1-(step-start)/time); const bump=.068')
      .replace('(1-t*t)*drop','(.69*r+.31*(1-Math.exp(-3*r)))*drop')
      .replace('end.z+spin.z*left','end.z+spin.z*(left+.66*Math.max(0,r-1))')
      .replace('y=.86+tier*.178','y=.89+tier*.176')
      .replace('return {scene,camera,update','return {scene,camera,root,front,update')
    return {contents,loader:'js'}
  })
  builder.onLoad({filter:/[\\/]js[\\/]shipping\.js$/},async({path})=>({
    contents:await readFile(path,'utf8')+'\nexport {spreader,harbour}',loader:'js'
  }))
  builder.onLoad({filter:/[\\/]js[\\/]ocean\.js$/},async({path})=>({
    contents:(await readFile(path,'utf8')).replace('23.,68.','86.,172.')
      .replace('.065,.295,.342','.016,.117,.226').replace('.146,.501,.515','.022,.381,.445')
      .replace('vec3(.51,.807,.79)','vec3(.37,.796,.82)'),loader:'js'
  }))
}}
const output=await build({absWorkingDir:process.cwd(),entryPoints:['movie.js'],plugins:[filmImports],write:false,bundle:true,minify:true,format:'iife',globalName:'Film',loader:{'.jpeg':'dataurl','.png':'dataurl'}})
const html=resolve('work',PASS+'.html')
await writeFile(html,'<!DOCTYPE html><meta charset="utf-8"><title>Dhira film renderer</title><style>@font-face{font-family:"EB Garamond";src:url(../../assets/web/eb-garamond-normal.woff2);font-weight:400 800}</style><link rel="stylesheet" href="../../styles.css">')
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>console.error(e))
  page.on('console',m=>console.log(m.text().slice(0,1350)))
  await page.goto(pathToFileURL(html).href)
  await page.addScriptTag({content:output.outputFiles[0].text})
  await page.evaluate(async([w,h,samples,background,endingOnly])=>{
    for(const name of ['Manrope','Garamond','EB Garamond'])await document.fonts.load('600 28px "'+name+'"')
    await document.fonts.load('italic 500 28px Garamond')
    window.render=await Film.prepare(w,h,samples,background,endingOnly)
  },[w,h,+MSAA,/^(wide|portrait)/.test(PASS),TIMES?TIMES.split(',').every(t=>+t>=19):+START>=19])
  const frames=TIMES?TIMES.split(',').map(Number):Array.from({length:Math.round((END-START)*FPS)},(_,i)=>i/+FPS+Number(START))
  const start=Date.now(),sheet=[]
  const files=new Set(await readdir(outDir))
  for(const [i,time] of frames.entries()){
    const key=TIMES?'t'+time:String(Math.round(time*FPS)).padStart(5,'0')
    if(!TIMES&&files.has(key+'.jpg')&&!process.env.REDO)continue
    // The interactive UHD master needs a crisp frame at any scroll stop.
    const data=Buffer.from(await page.evaluate(([t,uhd])=>window.render(t,uhd ? .975 : .965,!uhd),[time,Math.max(w,h)>=3840]),'base64')
    if(data.length<3000)throw new Error('Empty frame '+key)
    await writeFile(join(outDir,key+'.jpg'),data)
    if(TIMES){
      const input=await sharp(data).resize(416).toBuffer(),row=Math.floor(i/3)*Math.round(h*416/w)
      sheet.push({input,left:i%3*416,top:row})
      sheet.push({input:Buffer.from('<svg width="65" height="24"><rect width="65" height="24" fill="#0009"/><text x="7" y="17" font-size="14" fill="#fff">'+time+'s</text></svg>'),left:i%3*416,top:row})
    }
    if(i%30===0||i===frames.length-1)console.log(PASS,'frame',key,((Date.now()-start)/1000).toFixed(1)+'s')
  }
  if(TIMES)await sharp({create:{width:3*416,height:Math.ceil(frames.length/3)*Math.round(416*h/w),channels:3,background:'#222'}}).composite(sheet).jpeg({quality:94}).toFile('work/'+PASS+'.jpg')
}finally{await browser.close()}
