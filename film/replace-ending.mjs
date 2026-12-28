// node film/replace-ending.mjs [wide|portrait] [--dry-run]
// START=19 END=24 FPS=30 with film/render.mjs creates frames 00570–00719.
// A dry run leaves the replacements in .qa and accepts a test frame directory
// via ENDING_FRAMES. A normal run always uses the rendered film/work passes.
import {spawnSync} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readFile,readdir,rename,writeFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createFile} from 'mp4box'
import {segmentFilm} from './segments.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const dry=process.argv.includes('--dry-run')
const args=process.argv.slice(2).filter(arg=>arg!=='--dry-run')
if(args.length>1||args.length&&!['wide','portrait'].includes(args[0]))
  throw Error('Usage: node film/replace-ending.mjs [wide|portrait] [--dry-run]')
const frames=dry&&process.env.ENDING_FRAMES?resolve(process.env.ENDING_FRAMES):join(root,'film/work')
const qa=join(root,'.qa')
await mkdir(qa,{recursive:true})
const work=await mkdtemp(join(qa,'ending-'))
console.log('Staging in',work)
let ffmpeg=process.env.FFMPEG
if(!ffmpeg){
  for(const folder of ['film/work/libs','.qa/media-tools']){
    const dir=join(root,folder,'imageio_ffmpeg/binaries')
    const bin=(await readdir(dir).catch(()=>[])).find(name=>/^ffmpeg.*(\.exe|linux|macos)/.test(name))
    if(bin){ffmpeg=join(dir,bin);break}
  }
}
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
    config:bytes.subarray(config,config+bytes.readUInt32BE(config)),
    frames:samples.map(({offset,size})=>bytes.subarray(offset,offset+size))
  }
}

const replacements=[]
for(const pass of args.length?args:['wide','portrait']){
  const wide=pass==='wide'
  const dir=join(frames,pass)
  const entries=new Set(await readdir(dir))
  for(let i=570;i<720;i++){
    const key=String(i).padStart(5,'0')+'.jpg'
    if(!entries.has(key))throw Error('Missing frame '+join(dir,key))
  }
  for(const compact of [false,true]){
    const name='Dhira-Scroll-'+(wide?'Wide':'Portrait')+(compact?'-540':'')
    const target=join(root,'film/output',name+'.mp4')
    const result=join(work,name+'.mp4')
    const prefix=join(work,name+'-prefix.mp4')
    const tail=join(work,name+'-tail.mp4')
    const list=join(work,name+'.ffconcat')
    const w=wide?(compact?960:1280):(compact?540:720)
    const h=wide?(compact?540:720):(compact?960:1280)
    const crf=wide?(compact?25:24):26
    const original=inspect(await readFile(target))
    // 19.0 seconds lands on an IDR in all four 30 fps, six-frame GOP copies.
    run('-i',target,'-frames:v','570','-map','0:v:0','-c:v','copy',prefix)
    run('-framerate','30','-start_number','570','-i',join(dir,'%05d.jpg'),'-frames:v','150','-an',
      '-vf','scale='+w+':'+h+':flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,setsar=1,format=yuv420p',
      '-c:v','libx264','-level:v','3.1','-preset','slow','-threads','5','-crf',String(crf),
      // Limit map detail without changing the prefix's H.264 parameter sets.
      '-x264-params','zones=0,149,b=0.60',
      '-g','6','-bf','0','-refs','1','-sc_threshold','0','-colorspace','bt709','-color_range','tv',
      '-color_primaries','unknown','-color_trc','unknown','-video_track_timescale','15360',tail)
    const ending=inspect(await readFile(tail))
    if(!original.config.equals(ending.config)||ending.frames.length!==150)
      throw Error(name+' incompatible end sequence. Use the matching FFmpeg/libx264 version.')
    // Disable Annex B conversion to keep every original H.264 sample intact.
    await writeFile(list,'ffconcat version 1.0\nfile '+name+'-prefix.mp4\nfile '+name+'-tail.mp4\n')
    run('-f','concat','-auto_convert','0','-i',list,'-c:v','copy','-movflags','+faststart',
      '-metadata','title=Dhira International | From India to the world',result)
    const bytes=await readFile(result)
    const output=inspect(bytes)
    const {width,height,segments}=segmentFilm(bytes)
    if(width!==w||height!==h||segments.length!==20||bytes.indexOf('moov')>bytes.indexOf('mdat')||
       !output.config.equals(original.config)||output.frames.some((sample,i)=>
         !sample.equals(i<570?original.frames[i]:ending.frames[i-570])))
      throw Error(name+' failed splice validation')
    run('-i',result,'-an','-f','null','-')
    console.log(name,bytes.length,'bytes, 570 preserved + 150 new frames, 20 playable fragments')
    replacements.push({target,result,backup:join(work,name+'-original.mp4')})
  }
}
// Validate the entire requested set first. Keep recoverable originals for
// the editor and publish each replacement by renaming on the same volume.
if(!dry){
  for(const {target,backup} of replacements)await copyFile(target,backup)
  for(const {target,result} of replacements)await rename(result,target)
}
