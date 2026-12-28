import {createHash,randomBytes} from 'node:crypto'
import {products} from '../js/content.js'

const catalogue=products.map(p=>({kind:'products',data:{...p,image:p.id}}))
const maxBytes=32768
const units=new Set(['kg','tonnes','lb','g'])
const acceptedProducts=new Set([...products.map(p=>p.name),'Other'])
function field(value,max,required=false){
  if(value==null&&!required)return ''
  if(typeof value!=='string'||value.length>max||value.includes('\0')||(required&&!value.trim()))throw Error('Invalid field')
  return value.trim()
}
function item(d){
  const quantity=field(d.quantity,30,true)
  if(!units.has(d.unit)||!/^\d*\.?\d+(?:e[+-]?\d+)?$/i.test(quantity)||
    !(Number(quantity)>=.01&&Number(quantity)<=1e12))throw Error('Invalid quantity')
  return {product:field(d.product,180,true),quantity,unit:d.unit}
}
function normalize(d){
  if(!d||d.website||!acceptedProducts.has(d.product))throw Error('Invalid enquiry')
  const email=field(d.email,150,true)
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Invalid email')
  const extra=d.extra??[]
  if(!Array.isArray(extra)||extra.length>19)throw Error('Invalid extras')
  return {
    name:field(d.name,100,true),company:field(d.company,140,true),email,
    destination:field(d.destination,100,true),...item(d),
    message:field(d.message,2500,d.product==='Other'),phone:field(d.phone,32),
    country:field(d.country,100),grade:field(d.grade,180),
    packagingPreference:field(d.packagingPreference,180),extra:extra.map(item)
  }
}
// Bound bursts per warm function instance. Do not record IP addresses in
// enquiry files. Platform firewall rules can impose additional global limits.
function limited(windows,address){
  const now=Date.now()
  const key=createHash('sha256').update(address).digest('hex')
  const entry=windows.get(key)
  if(entry&&now<entry.until)return ++entry.requests>8
  if(windows.size>=4096)windows.delete(windows.keys().next().value)
  windows.set(key,{requests:1,until:now+60000})
  return false
}

export function business(put,env){
  const windows=new Map()
  return async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const error=(status,message)=>res.status(status).json({error:message})
    if(req.method==='GET')return res.status(200).json(catalogue)
    if(req.method!=='POST'){
      res.setHeader('Allow','GET, POST')
      return error(405,'Unsupported method.')
    }
    if(env.VERCEL_ENV!=='production'||!env.BLOB_STORE_ID)
      return error(503,'Enquiries are unavailable here. Your details have been kept in the form.')
    const {headers}=req
    if(!headers.host||headers.origin!=='https://'+headers.host)
      return error(403,'Open the enquiry form on this site.')
    if(headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')
      return error(415,'Expected a JSON enquiry.')
    if(Number(headers['content-length'])>maxBytes)return error(413,'Please shorten your enquiry.')
    const ip=headers['x-vercel-forwarded-for']||headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown'
    if(limited(windows,String(ip).split(',')[0].trim()))
      return error(429,'Please wait a minute before sending another enquiry.')
    let data
    try{
      const body=req.body
      if(body?.op!=='submit'||Buffer.byteLength(JSON.stringify(body))>maxBytes)throw Error('Invalid payload')
      data=normalize(body.data)
    }catch{
      return error(400,'Please check your contact details, products and quantities.')
    }
    const receivedAt=new Date().toISOString()
    const ref='DHI-ENQ-'+receivedAt.slice(0,10).replaceAll('-','')+'-'+randomBytes(8).toString('hex').toUpperCase()
    const path='enquiries/'+ref+'.json'
    try{
      const result=await put(path,JSON.stringify({ref,receivedAt,data},null,2),{
        access:'private',addRandomSuffix:false,allowOverwrite:false,
        contentType:'application/json',abortSignal:AbortSignal.timeout(12000)
      })
      if(result.pathname!==path)throw Error('Unconfirmed write')
    }catch{
      return error(503,'We could not confirm receipt. Your details are still in the form. Please try again.')
    }
    return res.status(201).json({ref})
  }
}
