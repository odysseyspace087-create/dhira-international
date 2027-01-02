import { build, transform } from 'esbuild'
import { products as catalogue } from './js/content.js'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { basename, extname } from 'node:path'
import { mkdir, writeFile, readFile, readdir, unlink } from 'node:fs/promises'

const web = process.argv.includes('--web')
const media = 'assets/web'
const out = web ? 'dist/static' : media
await mkdir(out, { recursive: true })
const urls={}
const emitted=new Set()
async function publish(name,data){
  let file=name
  if(web){
    const hash=createHash('sha256').update(data).digest('hex').slice(0,16)
    const ext=extname(name)
    file=basename(name,ext)+'-'+hash+ext
    urls[name]='static/'+file
    emitted.add(file)
  }
  await writeFile(out+'/'+file,data)
}
const products = catalogue.map(p => p.id)
// The first six photographs share the original contact sheet. Additional
// product images are already individual WebP files for the local catalogue.
const originalSheet = ['chilli', 'turmeric', 'cumin', 'pepper', 'coriander', 'cardamom']
await Promise.all(originalSheet.map(async(id, i) =>
  publish(id+'.webp',await sharp('assets/catalogue.png')
    .extract({ left: i % 3 * 512 + 6, top: Math.floor(i / 3) * 512 + 6, width: 500, height: 500 })
    .webp({quality: 88}).toBuffer())
))
if(web)await Promise.all(products.filter(id=>!originalSheet.includes(id)).map(async id=>{
  const file=id+'.webp'
  await publish(file,await readFile(media+'/'+file))
}))
const variants=['Wide','Portrait']
const streams={}
for(const variant of variants){
  const target='journey-'+variant.toLowerCase()
  await publish(target+'-map.webp',await readFile('film/output/Dhira-Markets-'+variant+'.webp'))
  if(web)await publish('preview-'+variant.toLowerCase()+'.mp4',await readFile('film/output/Dhira-Preview-'+variant+'.mp4'))
  for(const suffix of web?['','-540','-1080','-2160']:['','-540','-1080']){
    const name=target+suffix
    const mp4=await readFile('film/output/Dhira-Scroll-'+variant+suffix+'.mp4')
    await publish(name+'.mp4',mp4)
    if(web){
      const {segmentFilm}=await import('./film/segments.mjs')
      // Keep the full-bitrate MP4 and its byte index for native players and
      // individual stills. Only the seekable stream uses the lean HD encode.
      const source=segmentFilm(mp4)
      const {detail}=source
      const {codec,seconds,segments}=suffix==='-1080'
        ?segmentFilm(await readFile('film/output/Dhira-Scrub-'+variant+'-1080.mp4'),12)
        :source
      if(detail)await publish(name+'.json',Buffer.from(JSON.stringify(detail)))
      // A small independently playable opening gets the first frame on
      // screen. On constrained connections keep a single uninterrupted
      // stream so the second request can't starve a long first swipe.
      const sizes=segments.map(part=>part.length)
      const files=await Promise.all(segments.map(async(data,i)=>{
        const part=name+'-'+i+'.m4s'
        await publish(part,data)
        return urls[part]
      }))
      // Individual files also let a jump or interrupted transfer resume
      // at a keyframe without re-downloading the preceding footage.
      const body=name+'-stream.m4s'
      const start=suffix!=='-540'
      await publish(body,Buffer.concat(segments.slice(start?1:0)))
      streams[name+'.mp4']={variant:start?variant+suffix:variant,codec,seconds,sizes,start,body:urls[body],urls:files}
    }
  }
  await publish(target+'.webp',await readFile('film/output/Dhira-Background-'+variant+'.webp'))
}
await publish('harvest.webp',await sharp('assets/harvest-source.png').resize(1280).webp({quality: 83}).toBuffer())
await publish('three-license.txt',await readFile('node_modules/three/LICENSE'))
for (const [font, style] of [['eb-garamond','normal'],['eb-garamond','italic'],['manrope','normal']]) {
  const origin = 'node_modules/@fontsource-variable/' + font
  await publish(font+'-'+style+'.woff2',await readFile(origin+'/files/'+font+'-latin-wght-'+style+'.woff2'))
  await publish(font+'-license.txt',await readFile(origin+'/LICENSE'))
}
const shared = { entryPoints:['js/main.js'],bundle:true,minify:true,target:'es2020',legalComments:'linked' }

if (web) {
  await publish('dhira-logo.webp',await sharp('assets/dhira-logo.jpeg').webp({quality:90,effort:5}).toBuffer())
  await publish('mark.svg',await readFile(media+'/mark.svg'))
  let html=await readFile('index.html','utf8')
  let css=await readFile('styles.css','utf8')
  for(const [name,url] of Object.entries(urls)){
    const original=name==='dhira-logo.webp'?'assets/dhira-logo.jpeg':media+'/'+name
    html=html.replaceAll(original,url)
    css=css.replaceAll(original,basename(url))
  }
  await publish('styles.css',(await transform(css,{loader:'css',minify:true})).code)
  // A stable inline lookup avoids a serial request for a shared manifest
  // chunk. Only include media that the JS selects at runtime.
  const manifest=Object.fromEntries(Object.keys(urls).sort()
    .filter(name=>name.startsWith('preview-')||name.startsWith('journey-')&&!name.endsWith('.m4s')||products.includes(basename(name,'.webp')))
    .map(name=>[name,urls[name]]))
  manifest.streams=streams
    const openings=Object.fromEntries(Object.entries(streams).map(([name,{codec,urls:files,start,body}])=>[
      name.slice('journey-'.length,-4),{codec,href:start?files[0]:body,poster:start?urls[name.replace(/(-1080|-2160)?\.mp4$/,'.webp')]:undefined}
  ]))
  const head=await build({...shared,entryPoints:['js/preload.js'],format:'iife',write:false,legalComments:'inline',
    define:{__OPENINGS__:JSON.stringify(openings)}})
  // The stylesheet must not delay discovery of the selected film.
  const sheet='<link rel="stylesheet" href="styles.css">'
  html=html.replace(sheet,'').replace('</head>',()=>'<script>'+head.outputFiles[0].text+'</script>'+sheet+'</head>')
  const result=await build({...shared,format:'esm',splitting:true,outdir:out,
    metafile:true,entryNames:'script-[hash]',chunkNames:'[name]-[hash]',
    define:{__MEDIA_JSON__:JSON.stringify(JSON.stringify(manifest))}})
  const entries=Object.keys(result.metafile.outputs)
  const entry=entries.find(file=>result.metafile.outputs[file].entryPoint==='js/main.js')
  for(const file of entries)emitted.add(basename(file))
  html=html.replace('href="styles.css"','href="'+urls['styles.css']+'"')
    .replace('defer src="script.js"','type="module" src="static/'+basename(entry)+'"')
  await writeFile('dist/index.html',html)
  const worker=await readFile('js/navigation-worker.js','utf8')
  await writeFile('dist/navigation-worker.js',worker.replace('__HOME_HTML__',()=>JSON.stringify(html)))
  // Only retire old fingerprints from the generated directory.
  for(const file of await readdir(out)){
    if(!emitted.has(file)&&/-(?:[a-f0-9]{16}|[A-Z0-9]{8})\.[\w.]+$/.test(file))await unlink(out+'/'+file)
  }
  console.log('Static site ready in dist/')
} else {
  await build({...shared,format:'iife',outfile:'script.js'})
  await buildOffline()
}

// An offline client review copy with the same renderer and no external files.
async function buildOffline() {
  const read=path=>readFile(path,'utf8')
  async function data(filename,type) {
    return 'data:'+type+';base64,'+(await readFile(filename)).toString('base64')
  }
  const embedded={}
  for (const id of products) embedded[id]=await data(media+'/'+id+'.webp','image/webp')
  let css = await read('styles.css')
  for(const path of ['assets/dhira-logo.jpeg',...['manrope-normal','eb-garamond-normal','eb-garamond-italic'].map(f=>media+'/'+f+'.woff2')]){
    css=css.replaceAll(path,await data(path,path.endsWith('jpeg')?'image/jpeg':'font/woff2'))
  }
  const licenses=[]
  for (const path of ['script.js.LEGAL.txt',...['manrope-license.txt','eb-garamond-license.txt','three-license.txt'].map(f=>media+'/'+f)]) licenses.push(await read(path))
  let html=(await read('index.html'))
    .replace(/  <link rel="preload".+\n/g,'')
    .replace('assets/web/mark.svg',await data(media+'/mark.svg','image/svg+xml'))
    .replace('assets/web/harvest.webp',await data(media+'/harvest.webp','image/webp'))
    .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+css+'</style>')
    .replace('<script defer src="script.js"></script>','')
  // Render the compass before parsing the films. Small inert blocks let the browser
  // yield while reading the HTML and keep movie data out of the JS parser.
  const posters={}
  let payload=''
  for(const name of variants){
    const variant=name.toLowerCase(),file=media+'/journey-'+variant
    posters[variant]=await data(file+'.webp','image/webp')
    posters[variant+'Map']=await data(file+'-map.webp','image/webp')
    const mp4=await readFile(file+'-1080.mp4')
    const chunk=384*1024
    for(let offset=0;offset<mp4.length;offset+=chunk){
      const part=mp4.subarray(offset,offset+chunk).toString('base64')
      payload+='<script type="application/octet-stream" data-film="'+variant+'">'+part+'</script>\n'
    }
  }
  const runtime='window.embeddedProducts='+JSON.stringify(embedded)+';\nwindow.embeddedFilm='+JSON.stringify(posters)+';\n'+await read('script.js')
  html=html.replace('</body>',()=>'<script>'+runtime.replaceAll('</script','<\\/script')+'</script>\n'+payload+'<!--\n'+licenses.join('\n')+'\n-->\n</body>')
  await writeFile('Dhira-International.html',html)
  console.log('Ready. Open Dhira-International.html or run npm start.')
}
