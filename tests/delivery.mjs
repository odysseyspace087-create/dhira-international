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
  const variants=['wide','portrait'].flatMap(view=>['','-540','-1080','-2160'].map(suffix=>view+suffix))
  const films=new Set(source.match(/static\/journey-[\w-]+\.mp4/g))
  const rendition=path=>path.slice('static/journey-'.length,path.lastIndexOf('-'))
  assert.deepEqual([...films].map(rendition).sort(),[...variants].sort())
  for(const path of films){
    const r=await get(path,{Range:'bytes=0-2047'})
    assert.equal(r.status,206,path)
    assert.match(r.headers.get('content-range'),/^bytes 0-2047\//)
    assert.match(r.headers.get('content-type'),/video\/mp4/)
    assert.match(r.headers.get('cache-control')||'',/immutable/)
    const header=Buffer.from(await r.arrayBuffer())
    assert.ok(header.includes('moov'),path+' should have a front-loaded index')
    // The single video track ends its tkhd box with 16.16 fixed-point dimensions.
    const track=header.indexOf('tkhd')-4
    assert.ok(track>=0,path+' missing track header')
    const end=track+header.readUInt32BE(track)
    const [orientation,resolution='720']=rendition(path).split('-')
    const short=Number(resolution),long=short*16/9
    const size=[header.readUInt32BE(end-8)/65536,header.readUInt32BE(end-4)/65536]
    assert.deepEqual(size,orientation==='wide'?[long,short]:[short,long],path)
  }
  const segments=new Set(source.match(/static\/journey-[\w-]+\.m4s/g))
  assert.equal(segments.size,variants.length*21,'Expected one stream and twenty recovery files per rendition')
  for(const variant of variants){
    const pathFor=key=>[...segments].find(name=>name.startsWith('static/journey-'+variant+'-'+key+'-'))
    for(let i=0;i<20;i++)assert.ok(pathFor(i),'Missing '+variant+' fragment '+i)
    const compact=variant.endsWith('540')
    for(const id of compact?['stream']:[0,'stream']){
      const path=pathFor(id)
      assert.ok(path)
      const r=await get(path)
      assert.equal(r.status,200,path)
      assert.match(r.headers.get('cache-control')||'',/max-age=31536000,\s*immutable/)
      const data=Buffer.from(await r.arrayBuffer())
      let groups=0
      for(let start=0;start<data.length;){
        const length=data.readUInt32BE(start)
        assert.ok(length>=8&&start+length<=data.length)
        if(data.toString('ascii',start+4,start+8)==='moof')groups++
        start+=length
      }
      assert.equal(groups,compact?20:id===0?1:19,'Unexpected fragment count')
      if(compact||id===0){
        const init=data.indexOf('moov'),fragment=data.indexOf('moof')
        assert.equal(data.toString('ascii',4,8),'ftyp')
        assert.ok(init>0&&fragment>init&&data.indexOf('mdat')>fragment,path+' initialization and fragment')
      }else assert.equal(data.toString('ascii',4,8),'moof')
    }
  }
  console.log('Compression, caching, MP4 ranges, dimensions and fragment sets passed for',variants.length,'renditions at',base)
}finally{local?.close()}
