import { build } from 'esbuild'
import sharp from 'sharp'
import { mkdir, copyFile, writeFile, readFile } from 'node:fs/promises'

const web = process.argv.includes('--web')
const output = web ? 'dist/' : ''
const media = output + 'assets/web'
await mkdir(media, { recursive: true })
const products = ['chilli', 'turmeric', 'cumin', 'pepper', 'coriander', 'cardamom']
await Promise.all(products.map((id, i) =>
  sharp('assets/catalogue.png')
    .extract({ left: i % 3 * 512 + 6, top: Math.floor(i / 3) * 512 + 6, width: 500, height: 500 })
    .webp({quality: 88}).toFile(media + '/' + id + '.webp')
))
const variants=['Wide','Portrait']
for(const variant of variants){
  const target=media+'/journey-'+variant.toLowerCase()
  await copyFile('film/output/Dhira-Scroll-'+variant+'.mp4',target+'.mp4')
  await copyFile('film/output/Dhira-Background-'+variant+'.webp',target+'.webp')
}
await sharp('assets/harvest-source.png').resize(1280).webp({quality: 83}).toFile(media + '/harvest.webp')
await copyFile('node_modules/three/LICENSE',media+'/three-license.txt')
for (const [font, style] of [['eb-garamond','normal'],['eb-garamond','italic'],['manrope','normal']]) {
  const origin = 'node_modules/@fontsource-variable/' + font
  await copyFile(origin+'/files/'+font+'-latin-wght-'+style+'.woff2', media+'/'+font+'-'+style+'.woff2')
  await copyFile(origin+'/LICENSE', media+'/'+font+'-license.txt')
}
const shared = { bundle:true, format:'iife', minify:true, target:'es2020', legalComments:'linked' }
await build({ ...shared, entryPoints:['js/main.js'], outfile:output+'script.js' })

if (web) {
  for (const file of ['index.html', 'styles.css', 'assets/dhira-logo.jpeg', 'assets/web/mark.svg']) {
    await copyFile(file, output + file)
  }
  console.log('Static site ready in dist/')
} else {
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
  // Show the poster and controls first. Small inert blocks let the browser
  // yield while reading the HTML and keep movie data out of the JS parser.
  const posters={}
  let payload=''
  for(const name of variants){
    const variant=name.toLowerCase(),file=media+'/journey-'+variant
    posters[variant]=await data(file+'.webp','image/webp')
    const mp4=await readFile(file+'.mp4')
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
