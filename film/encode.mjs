import {spawnSync} from 'node:child_process'
import {mkdir,readdir,readFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'

process.chdir(dirname(fileURLToPath(import.meta.url)))
await mkdir('output',{recursive:true})
const local='work/libs/imageio_ffmpeg/binaries/'
const bin=(await readdir(local).catch(()=>[])).find(f=>/^ffmpeg.*(\.exe|linux|macos)/.test(f))
const ffmpeg=process.env.FFMPEG||(bin?join(local,bin):'ffmpeg')

const options=[
  ['hd','Dhira-Journey-1080p',1920,1080,16,60],
  ['hd','Dhira-Journey-Web',1280,720,22,15],
  ['site','Dhira-Journey-Square',960,960,22,15],
  ['wide','Dhira-Background-Wide',1536,864,22,15],
  ['portrait','Dhira-Background-Portrait',720,1280,23,15]
]
function run(args){
  const result=spawnSync(ffmpeg,['-hide_banner','-loglevel','error',...args],{stdio:'inherit',windowsHide:true})
  if(result.error)throw result.error
  if(result.status!==0)throw Error('FFmpeg exited '+result.status)
}
for(const [pass,name,w,h,crf,keyint] of options){
  if(process.argv[2]&&process.argv[2]!==pass)continue
  const dir='work/'+pass
  const entries=new Set(await readdir(dir))
  for(let i=0;i<720;i++){
    if(!entries.has(String(i).padStart(5,'0')+'.jpg'))throw Error(pass+' missing frame '+i)
  }
  const target='output/'+name+'.mp4'
  console.log('Encoding',target)
  run(['-y','-framerate','30','-i',dir+'/%05d.jpg','-frames:v','720','-an',
    '-vf','scale='+w+':'+h+':flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-c:v','libx264','-preset','fast','-crf',String(crf),'-threads','5',
    '-g',String(keyint),'-keyint_min',String(keyint),'-sc_threshold','0',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
    '-movflags','+faststart','-metadata','title=Dhira International | From India to Dubai and Bangladesh',target])
  const contents=await readFile(target)
  const moov=contents.indexOf('moov'),mdat=contents.indexOf('mdat')
  if(moov===-1||moov>mdat)throw Error('Index not at front')
  console.log(name,(contents.length/1e6).toFixed(2),'MB. Decoding all frames.')
  run(['-xerror','-i',target,'-an','-f','null','-'])
  if(keyint===15){
    await sharp(dir+'/00000.jpg').resize(w,h).webp({quality:88}).toFile('output/'+name+'.webp')
  }
}
