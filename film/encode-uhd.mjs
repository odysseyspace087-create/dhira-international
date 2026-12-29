// Encode each scroll rendition directly from its own 4K camera pass.
import {spawnSync} from 'node:child_process'
import {copyFile,readFile,readdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {profiles,dimensions,encodeOptions} from './scroll-profiles.mjs'
import {segmentFilm} from './segments.mjs'

process.chdir(dirname(fileURLToPath(import.meta.url)))
const [pass,only]=process.argv.slice(2)
if(!['wide','portrait'].includes(pass))throw Error('Choose wide or portrait')
const folder='work/'+pass+'-uhd'
const name=pass==='wide'?'Wide':'Portrait'
const frames=new Set(await readdir(folder))
for(let i=0;i<720;i++){
  const path=String(i).padStart(5,'0')+'.jpg'
  if(!frames.has(path))throw Error('Missing '+folder+'/'+path)
}
const first=folder+'/00000.jpg'
const {width,height}=await sharp(first).metadata()
if(dimensions(pass,2160).join('x')!==width+'x'+height)throw Error('Expected UHD source artwork')
function ffmpeg(...args){
  const r=spawnSync(process.env.FFMPEG||'ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-xerror',...args],
    {stdio:'inherit',windowsHide:true})
  if(r.error)throw r.error
  if(r.status!==0)throw Error('FFmpeg exited '+r.status)
}

if(only&&!profiles.some(([short])=>short===Number(only)))throw Error('Unknown rendition')
for(const [short] of profiles){
  if(only&&short!==Number(only))continue
  const [w,h]=dimensions(pass,short)
  const file='Dhira-Scroll-'+name+(short===720?'':'-'+short)+'.mp4'
  const path=folder+'/'+file
  console.log('Encoding',file,w,h)
  ffmpeg(...encodeOptions(pass,short,folder,path))
  const data=await readFile(path)
  const film=segmentFilm(data)
  if(film.width!==w||film.height!==h||!data.includes('moov')||data.indexOf('moov')>data.indexOf('mdat'))
    throw Error('Failed size or MP4 index verification')
  ffmpeg('-threads','4','-i',path,'-f','null','-')
  await copyFile(path,'output/'+file)
  console.log(file,data.length,'bytes, verified 720 frames and',film.segments.length,'segments')
}
// This short, low bitrate copy covers unbuffered frames during a fast fling.
if(!only||only==='720'){
  const size=dimensions(pass,360).join(':')
  ffmpeg('-y','-i','output/Dhira-Scroll-'+name+'.mp4','-an','-vf','fps=15,scale='+size+':flags=lanczos',
    '-c:v','libx264','-threads','4','-preset','slow','-crf','25','-maxrate','246k','-bufsize','164k',
    '-g','8','-keyint_min','8','-sc_threshold','0','-bf','0','-refs','1','-pix_fmt','yuv420p',
    '-movflags','+faststart','output/Dhira-Preview-'+name+'.mp4')
}
if(!only||only==='1080'){
  // Full HD scroll track. Encode directly from the camera pass
  // at the same 30 fps, with a longer GOP for smaller transfers.
  const size=dimensions(pass,1080).join(':')
  const filter='scale='+size+':flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,'+
    'setsar=1,format=yuv420p,unsharp=5:5:.28:5:5:0'
  ffmpeg('-y','-filter_threads','3','-threads','3','-framerate','30','-i',folder+'/%05d.jpg','-an','-vf',filter,
    '-c:v','libx264','-threads','5','-preset','slow','-profile:v','high','-level:v','4.0','-crf','20',
    '-maxrate','3400k','-bufsize','2600k','-x264-params','aq-mode=3:chroma-qp-offset=-4',
    '-g','12','-keyint_min','12','-sc_threshold','0','-bf','0','-refs','1','-pix_fmt','yuv420p',
    '-colorspace','bt709','-color_range','tv','-color_primaries','bt709','-color_trc','bt709',
    '-video_track_timescale','15360','-movflags','+faststart','output/Dhira-Scrub-'+name+'-1080.mp4')
  await sharp(first).resize(...dimensions(pass,1080)).sharpen({sigma:1.1,m1:.5,m2:1.1})
    .webp({quality:91,effort:5}).toFile('output/Dhira-Background-'+name+'.webp')
}
