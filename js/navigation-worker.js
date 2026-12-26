// Network first, with one recent public homepage for slow repeat visits.
const home=self.location.origin+'/'
const cacheName='dhira-home-v1'
const stamp='x-dhira-saved'
const maxAge=10*60*1000
const isHome=url=>url===home||url===home+'index.html'

// Store the timestamp on the cache key, leaving the network response intact.
async function save(response,started){
  const cache=await caches.open(cacheName)
  const [previous]=await cache.keys(home)
  if(previous&&Number(previous.headers.get(stamp))>started)return
  await cache.put(new Request(home,{headers:{[stamp]:String(started)}}),response)
}
async function recent(){
  const cache=await caches.open(cacheName)
  const [key]=await cache.keys(home)
  const age=Date.now()-Number(key?.headers.get(stamp))
  if(age>=0&&age<=maxAge)return cache.match(key)
}

self.addEventListener('install',event=>{
  // Build-time HTML matches this deployment and needs no extra request.
  const page=new Response(__HOME_HTML__,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'public, max-age=0, must-revalidate'
  }})
  event.waitUntil(save(page,Date.now()).catch(()=>{}).then(()=>self.skipWaiting()))
})

async function update(response,started){
  if(response.status!==200||response.redirected||!isHome(response.url)||
    !/^text\/html\b/i.test(response.headers.get('content-type'))||
    /\b(private|no-store)\b/i.test(response.headers.get('cache-control')))return
  const copy=response.clone()
  const html=await copy.clone().text()
  if(html.includes('id="film-loader"')&&html.includes('id="home"')&&html.includes('</html>'))
    await save(copy,started)
}

self.addEventListener('fetch',event=>{
  const {request}=event
  if(request.method!=='GET'||request.mode!=='navigate'||!isHome(request.url)||
    ['reload','no-store','no-cache'].includes(request.cache))return
  const started=Date.now()
  const network=fetch(request)
  event.waitUntil(network.then(response=>update(response,started)).catch(()=>{}))
  const cached=recent().catch(()=>undefined)
  const fallback=()=>cached.then(page=>page||network)
  event.respondWith(Promise.race([
    network.then(response=>response.status>=500?fallback():response,fallback),
    new Promise(resolve=>setTimeout(resolve,300)).then(fallback)
  ]))
})
