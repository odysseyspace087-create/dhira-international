import {spawnSync} from 'node:child_process'
import {readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const local='work/libs/imageio_ffmpeg/binaries'
const bin=(await readdir(local).catch(()=>[])).find(f=>/^ffmpeg.*(\.exe|linux|macos)/.test(f))
const ffmpeg=process.env.FFMPEG||(bin?join(local,bin):'ffmpeg')
function run(args){
  const result=spawnSync(ffmpeg,['-hide_banner','-loglevel','error',...args],{stdio:'inherit',windowsHide:true})
  if(result.error)throw result.error
  if(result.status!==0)throw Error('FFmpeg exited '+result.status)
}

// Keep the original background renders for editing. Use short, closed groups
// of six frames without reordered pictures to make frequent MP4 seeks cheap.
const compact=process.argv.includes('--compact')
const formats=compact?[['Wide',960,25],['Portrait',540,26]]:[['Wide',1280,24],['Portrait',720,26]]
for(const [variant,width,crf] of formats){
  const input='output/Dhira-Background-'+variant+'.mp4'
  const output='output/Dhira-Scroll-'+variant+(compact?'-540':'')+'.mp4'
  run(['-y','-i',input,'-an','-vf','scale='+width+':-2:flags=lanczos',
    '-c:v','libx264','-preset','slow','-threads','5','-pix_fmt','yuv420p','-crf',String(crf),
    '-g','6','-bf','0','-refs','1','-sc_threshold','0','-movflags','+faststart',output])
  const contents=await readFile(output)
  if(contents.indexOf('moov')<0||contents.indexOf('moov')>contents.indexOf('mdat'))throw Error('Missing fast start')
  run(['-xerror','-i',output,'-an','-f','null','-'])
  console.log(variant,contents.length,'bytes, decoded successfully')
}
