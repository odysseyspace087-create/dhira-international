// Serve only a static build directory. Run directly with node tests/http.mjs dist.
import { readFile, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { brotliCompressSync, gzipSync } from 'node:zlib'

export async function serve(root='dist',port=0){
  const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml',
    '.webp':'image/webp','.avif':'image/avif','.jpeg':'image/jpeg','.woff2':'font/woff2',
    '.mp4':'video/mp4','.m4s':'video/iso.segment','.json':'application/json','.bin':'application/octet-stream'}
  // Precompute representations outside the timed window. Simulate a warm CDN,
  // including conditional requests and byte ranges for the browser media stack.
  const files=new Map()
  for(const name of await readdir(root,{recursive:true})){
    const type=types[extname(name)]
    if(!type)continue
    const data=await readFile(join(root,name))
    const encoded=/^text|svg|json/.test(type)?{br:brotliCompressSync(data),gzip:gzipSync(data)}:{}
    files.set('/'+name.replaceAll('\\','/'),{type,data,...encoded})
  }
  const server=http.createServer((req,res)=>{
    const path=req.url.split('?')[0]
    const file=files.get(path==='/'?'/index.html':path)
    if(!file)return res.writeHead(404).end()
    const accept=req.headers['accept-encoding']||''
    const encoding=file.br&&(accept.includes('br')?'br':accept.includes('gzip')?'gzip':null)
    const body=file[encoding]||file.data
    const etag='"'+body.length+'-'+(encoding||'raw')+'"'
    const headers={'Content-Type':file.type,'Accept-Ranges':'bytes',ETag:etag,
      'Cache-Control':path.startsWith('/static/')?'public,max-age=31536000,immutable':'public,max-age=0,must-revalidate'}
    if(encoding)Object.assign(headers,{'Content-Encoding':encoding,Vary:'Accept-Encoding'})
    if(req.headers['if-none-match']===etag)return res.writeHead(304,headers).end()
    const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    if(range&&(!req.headers['if-range']||req.headers['if-range']===etag)){
      const start=range[1]?+range[1]:Math.max(0,body.length-Number(range[2]))
      const end=range[1]&&range[2]?Math.min(body.length-1,+range[2]):body.length-1
      if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+body.length}).end()
      return res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${body.length}`,
        'Content-Length':end-start+1}).end(body.subarray(start,end+1))
    }
    res.writeHead(200,{...headers,'Content-Length':body.length}).end(body)
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve))
  return server
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const server=await serve(process.argv[2],Number(process.env.PORT||4173))
  console.log('Test build served at http://127.0.0.1:'+server.address().port+'/')
}
