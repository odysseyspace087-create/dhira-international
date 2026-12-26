// The production build substitutes content-addressed URLs. File previews
// retain relative paths so index.html continues to work without a server.
const urls=typeof __MEDIA_JSON__==='string' ? JSON.parse(__MEDIA_JSON__) : null
export function media(name){return urls ? urls[name] : 'assets/web/'+name}

// Pick a rendition once, before requesting any video. Do not replace the
// current source in response to a momentary dip in frame rate or bandwidth.
export function compactFilm(){
  if(location.protocol==='file:'||window.embeddedFilm)return false
  const {connection,deviceMemory:memory,hardwareConcurrency:cores}=navigator
  const pixels=Math.min(innerWidth,innerHeight)*devicePixelRatio
  if(cores<=2||memory<=2||(pixels<=540&&(cores<=4||memory<=4)))return true
  if(/(^|-)2g$|^3g$/.test(connection?.effectiveType))return true
  // Use measured transfer speed only for non-trivial network samples. Exclude
  // connection setup and cached responses, and leave fast displays at 720p.
  const samples=performance.getEntriesByType('resource').filter(e=>
    e.transferSize>20000&&e.responseEnd-e.responseStart>=100)
  let bytes=0,ms=0
  for(const e of samples){bytes+=e.transferSize;ms+=e.responseEnd-e.responseStart}
  return ms>0&&8*bytes/ms<2400&&connection?.downlink<3
}
