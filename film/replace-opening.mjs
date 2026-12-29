// Replace only one shot, preserving all other video samples. For --packing
// use render.mjs with START=3.2 and END=8.8. The opening uses 0 to 2.
import {spawnSync} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readFile,rename,writeFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createFile} from 'mp4box'
import sharp from 'sharp'
import {profiles,dimensions,encodeOptions,previewOptions} from './scroll-profiles.mjs'
import {segmentFilm} from './segments.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const qa=join(root,'.qa')
await mkdir(qa,{recursive:true})
const packing=process.argv.includes('--packing')
const scene=packing?'packing':'opening'
const work=await mkdtemp(join(qa,scene+'-'))
console.log('Staging in',work)
const ffmpeg=process.env.FFMPEG
function run(...options){
  const r=spawnSync(ffmpeg||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-xerror',...options],
    {stdio:'inherit',windowsHide:true})
  if(r.error)throw r.error
  if(r.status!==0)throw Error('FFmpeg exited '+r.status)
}
function inspect(bytes){
  const source=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  source.fileStart=0
  const file=createFile(true)
  file.appendBuffer(source)
  const track=file.getInfo().videoTracks[0]
  const samples=file.getTrackSamplesInfo(track.id)
  const config=bytes.indexOf('avcC')-4
  if(config<0)throw Error('Missing H.264 decoder configuration')
  return {
    samples,track,
    config:bytes.subarray(config,config+bytes.readUInt32BE(config)),
    frames:samples.map(({offset,size})=>bytes.subarray(offset,offset+size))
  }
}


const files=[]
for(const pass of ['wide','portrait']){
  const name=pass==='wide'?'Wide':'Portrait'
  const dir=join(root,'film/work',pass+'-'+scene)
  const first=join(dir,packing?'00096.jpg':'00000.jpg')
  const {width,height}=await sharp(first).metadata()
  if(dimensions(pass,2160).join('x')!==width+'x'+height)throw Error('Expected UHD '+pass+' render')
  for(const [short,scrub=false] of [...profiles.map(([size])=>[size]),[1080,true],[360]]){
    const preview=short===360
    const kind=preview?'Preview':scrub?'Scrub':'Scroll'
    const stem='Dhira-'+kind+'-'+name+(preview||short===720?'':'-'+short)
    const target=join(root,'film/output',stem+'.mp4')
    const output=join(work,stem+'.mp4')
    const head=join(work,stem+'-head.mp4')
    const shot=join(work,stem+'-shot.mp4')
    const tail=join(work,stem+'-tail.mp4')
    const list=join(work,stem+'.ffconcat')
    const [w,h]=dimensions(pass,short)
    const original=inspect(await readFile(target))
    // Both boundaries must be closed GOPs. The 15 fps preview uses
    // multiples of eight and is derived from the completed 720p edit.
    const fps=preview?15:30
    const start=packing?Math.round(3.2*fps):0
    const end=packing?(preview?136:264):(preview?32:60)
    const count=end-start
    if(!original.samples[start]?.is_sync||!original.samples[end]?.is_sync)
      throw Error('Missing splice keyframe '+stem)
    if(preview)run('-ss',String(start/fps),...previewOptions(pass,join(work,'Dhira-Scroll-'+name+'.mp4'),shot,count))
    else run(...encodeOptions(pass,short,dir,shot,start,{count,scrub}))
    const edited=inspect(await readFile(shot))
    if(!original.config.equals(edited.config)||edited.frames.length!==count)
      throw Error('Incompatible H.264 shot for '+stem)
    if(start)run('-i',target,'-frames:v',String(start),'-map','0:v:0','-c:v','copy',head)
    run('-ss',(end/fps).toFixed(6),'-i',target,'-map','0:v:0','-c:v','copy',tail)
    const parts=start?['head','shot','tail']:['shot','tail']
    await writeFile(list,'ffconcat version 1.0\n'+parts.map(p=>'file '+stem+'-'+p+'.mp4\n').join(''))
    run('-f','concat','-auto_convert','0','-i',list,'-c:v','copy','-movflags','+faststart',output)
    const bytes=await readFile(output)
    const result=inspect(bytes)
    if(result.track.video.width!==w||result.track.video.height!==h||result.frames.length!==24*fps||
       bytes.indexOf('moov')>bytes.indexOf('mdat')||!original.config.equals(result.config)||
       result.samples.some((s,i)=>s.cts!==s.dts||s.dts*fps!==i*result.track.timescale||
         s.duration*fps!==result.track.timescale||s.is_sync!==original.samples[i].is_sync||
         !result.frames[i].equals(i>=start&&i<end?edited.frames[i-start]:original.frames[i])))
      throw Error('Frame or timestamp mismatch in '+stem)
    if(!preview)segmentFilm(bytes,scrub?12:6)
    run('-threads','4','-i',output,'-f','null','-')
    console.log(stem,bytes.length,'bytes, verified',result.frames.length-count,'unchanged samples')
    files.push({target,output,backup:join(work,stem+'-original.mp4')})
  }
  if(packing)continue
  const poster='Dhira-Background-'+name
  const output=join(work,poster+'.webp')
  await sharp(first).resize(...dimensions(pass,1080)).sharpen({sigma:1.1,m1:.5,m2:1.1})
    .webp({quality:91,effort:5}).toFile(output)
  files.push({target:join(root,'film/output',poster+'.webp'),output,backup:join(work,poster+'-original.webp')})
}
if(!process.argv.includes('--dry-run')){
  for(const file of files)await copyFile(file.target,file.backup)
  for(const file of files)await rename(file.output,file.target)
  console.log('Installed the '+scene+' shot in both orientations')
}
