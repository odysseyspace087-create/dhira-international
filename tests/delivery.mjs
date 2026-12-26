// Run locally against dist, or pass the deployed HTTPS origin as TEST_URL.
import assert from 'node:assert/strict'
import {serve} from './http.mjs'

const local=process.env.TEST_URL?null:await serve()
const base=process.env.TEST_URL||'http://127.0.0.1:'+local.address().port+'/'
const get=(path,headers={})=>fetch(new URL(path,base),{headers,redirect:'error'})
try{
  const page=await get('./')
  assert.equal(page.status,200)
  assert.doesNotMatch(page.headers.get('cache-control')||'',/immutable/)
  const html=await page.text()
  const js=html.match(/src="(static\/script-[^"]+\.js)"/)?.[1]
  const css=html.match(/href="(static\/styles-[^"]+\.css)"/)?.[1]
  assert.ok(js&&css,'Expected fingerprinted JS and CSS')
  let source
  for(const path of ['./',js,css]){
    let decoded
    for(const encoding of ['br','gzip']){
      const res=await get(path,{'Accept-Encoding':encoding})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('content-encoding'),encoding,path+' compression')
      if(path!=='./')assert.match(res.headers.get('cache-control')||'',/max-age=31536000,\s*immutable/)
      const body=await res.text()
      if(decoded)assert.equal(decoded,body)
      decoded=body
    }
    if(path===js)source=decoded
  }
  const films=new Set(source.match(/static\/journey-[\w-]+\.mp4/g))
  assert.equal(films.size,4)
  for(const path of films){
    const r=await get(path,{Range:'bytes=0-2047'})
    assert.equal(r.status,206,path)
    assert.match(r.headers.get('content-range'),/^bytes 0-2047\//)
    assert.match(r.headers.get('content-type'),/video\/mp4/)
    assert.match(r.headers.get('cache-control')||'',/immutable/)
    const header=Buffer.from(await r.arrayBuffer())
    assert.ok(header.includes('moov'),path+' should have a front-loaded index')
  }
  const segments=new Set(source.match(/static\/journey-[\w-]+\.m4s/g))
  assert.equal(segments.size,46,'Expected four openings, two continuations and ten later files per rendition')
  for(const variant of ['wide','wide-540','portrait','portrait-540']){
    const parts=[0,...Array.from({length:10},(_,i)=>i+10)].map(i=>{
      const path=[...segments].find(name=>name.startsWith('static/journey-'+variant+'-'+i+'-'))
      assert.ok(path,'Missing '+variant+' segment '+i)
      return path
    })
    // Segment zero must initialize a decoder without a separate init request.
    const r=await get(parts[0])
    assert.equal(r.status,200,parts[0])
    assert.match(r.headers.get('cache-control')||'',/max-age=31536000,\s*immutable/)
    const data=Buffer.from(await r.arrayBuffer())
    let groups=0
    for(let start=0;start<data.length;){
      const length=data.readUInt32BE(start)
      assert.ok(length>=8&&start+length<=data.length)
      if(data.toString('ascii',start+4,start+8)==='moof')groups++
      start+=length
    }
    const compact=variant.endsWith('540')
    assert.equal(groups,compact?10:1,'Unexpected opening fragment count')
    if(!compact){
      const next=[...segments].find(name=>name.startsWith('static/journey-'+variant+'-1-'))
      const continuation=await get(next)
      assert.equal(continuation.status,200)
      const rest=Buffer.from(await continuation.arrayBuffer())
      assert.equal(rest.toString('ascii',4,8),'moof')
    }
    const init=data.indexOf('moov'),fragment=data.indexOf('moof')
    assert.equal(data.toString('ascii',4,8),'ftyp')
    assert.ok(init>0&&fragment>init&&data.indexOf('mdat')>fragment,parts[0]+' initialization and fragment')
  }
  console.log('Compression, caching, four MP4 ranges and all four fragment sets passed at',base)
}finally{local?.close()}
