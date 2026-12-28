import {get,put} from '@vercel/blob'
import {business} from '../lib/inbox.mjs'

// Confirm the server-generated path directly against private storage. No
// caller can supply a path, read a record or list the inbox over this API.
export default business(async (pathname,body,options)=>{
  const result=await put(pathname,body,options)
  const saved=await get(pathname,{
    access:'private',useCache:false,abortSignal:options.abortSignal
  })
  if(saved?.statusCode!==200||await new Response(saved.stream).text()!==body)
    throw Error('Could not confirm the stored enquiry')
  return result
},process.env)
