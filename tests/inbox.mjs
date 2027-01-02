import assert from 'node:assert/strict'
import {business} from '../lib/inbox.mjs'
import entry from '../api/business.mjs'

const env={VERCEL_ENV:'production',BLOB_STORE_ID:'test'}
const headers={host:'example.test',origin:'https://example.test','content-type':'application/json'}
const data={name:'QA Buyer',company:'QA',email:'buyer@example.com',destination:'Santos, Brazil',
  product:'Red Chilli',quantity:'50',unit:'kg',extra:[{product:'Cumin',quantity:'2',unit:'lb'}]}
const records=[]
const store=async(pathname,body,config)=>{
  records.push({pathname,body:JSON.parse(body),config})
  return {pathname}
}
async function call(handler,expected,opts={}){
  let result
  const res={setHeader(){},status(code){this.code=code;return this},json(json){result=json}}
  await handler({headers,method:'POST',body:{op:'submit',data},...opts},res)
  assert.equal(res.code,expected,JSON.stringify(result))
  return result
}
const handler=business(store,env)
const catalogue=await call(entry,200,{method:'GET'})
assert(catalogue.length===40&&catalogue.every(p=>p.kind==='products'&&p.data.localName))
assert.equal(new Set(catalogue.map(p=>p.data.name)).size,40)
for (const {data:{name}} of catalogue) {
  const accept=business(async(pathname,body)=>{
    assert.equal(JSON.parse(body).data.product,name)
    return {pathname}
  },env)
  await call(accept,201,{body:{op:'submit',data:{...data,product:name}}})
}
const receipt=await call(handler,201)
assert.deepEqual(Object.keys(receipt),['ref'])
assert.match(receipt.ref,/^DHI-ENQ-\d{8}-[A-F0-9]{16}$/)
const {pathname,config,body}=records[0]
assert.equal(pathname,'enquiries/'+receipt.ref+'.json')
assert.equal(body.ref,receipt.ref)
assert.deepEqual(body.data.extra,data.extra)
assert.equal(body.data.destination,data.destination)
assert.equal(config.access,'private')
assert.equal(config.allowOverwrite,false)
assert.equal(config.addRandomSuffix,false)
assert.deepEqual(await call(handler,200,{method:'GET'}),catalogue)
await call(handler,405,{method:'DELETE'})
await call(handler,403,{headers:{...headers,origin:'https://other.test'}})
await call(handler,415,{headers:{...headers,'content-type':'text/plain'}})
await call(handler,413,{headers:{...headers,'content-length':'40000'}})
await call(handler,400,{body:{op:'list'}})
for(const invalid of [{email:'bad'},{quantity:'-1'},{website:'spam'},{destination:'  '},{product:'Other'},{extra:[{}]}])
  await call(handler,400,{body:{op:'submit',data:{...data,...invalid}}})
await call(handler,429)
await call(business(store,{...env,VERCEL_ENV:'preview'}),503)
await call(business(store,{VERCEL_ENV:'production'}),503)
await call(business(async()=>{throw Error('Unavailable')},env),503)
await call(business(async()=>({pathname:'wrong'}),env),503)
assert.equal(records.length,1)
console.log('Private inbox tests passed for validation, origin, rate limiting, unavailable storage, privacy and receipt.')
