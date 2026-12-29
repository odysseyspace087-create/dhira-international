// The production build substitutes content-addressed URLs. File previews
// retain relative paths so index.html continues to work without a server.
const urls=typeof __MEDIA_JSON__==='string' ? JSON.parse(__MEDIA_JSON__) : null
export function media(name){return urls ? urls[name] : 'assets/web/'+name}
export function streamFor(name){return urls?.streams?.[name]}

// Keep iPhone and iPad on WebKit's native H.264 byte-range player, even
// where an in-app browser exposes a partial MediaSource implementation.
// iPadOS can request the desktop version of a site.
export function appleTouchVideo(){
  return /iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
}

// A narrow desktop window or a low network estimate must not change the
// minimum resolution. Touch laptops with a mouse also use the desktop path.
export function desktopFilm(){
  if(appleTouchVideo()||navigator.userAgentData?.mobile||
    /Android|Mobile|Tablet/i.test(navigator.userAgent))return false
  return !matchMedia('(pointer: coarse)').matches||matchMedia('(any-pointer: fine)').matches
}

// Measure seconds of contiguous video gained per second of real time. Start
// conservatively until we have a sample, but never wait to sample a cache hit.
export function openingBuffer(stream,compact){
  // Segments arrive in whole 1.2 s steps. A native range grows in smaller
  // increments, so exclude its initial connection and metadata latency.
  // Count time spent preloading before the player bundle arrived. Otherwise
  // the first bytes already in memory make a slow link look much faster.
  const hint=window.dhiraOpening
  const start=stream&&hint?.href===(stream.start?stream.urls[0]:stream.body)?hint.start:performance.now()
  // A fast cached prefix says little about the network. Reserve enough for
  // a wheel gesture on desktop and a longer inertial swipe on touch screens.
  const desktop=desktopFilm()
  // On a fresh desktop a fast start can be followed by a transport stall.
  // Cover the whole six-second opening scrub before allowing wheel input.
  const reserve=hint?.returning?(desktop?3.59:6):(desktop?6:2.4)
  const minimum=stream?.start?reserve:stream&&hint?.returning?6:1.2
  let first=stream?{ahead:0,now:start}:null,rate
  return (ahead,now)=>{
    if(ahead>0&&!first)first={ahead,now}
    if(first&&ahead>first.ahead&&now-first.now>=250)
      rate=1000*(ahead-first.ahead)/(now-first.now)
    // A rapid scroll can traverse the timeline in about five seconds.
    // Build more headroom on a cold, slower connection without delaying a
    // cached start. Never wait for the 4K download here.
    if(desktop&&stream?.start&&!hint?.returning){
      if(rate===undefined)return minimum
      return Math.max(minimum,Math.min(12,24-rate*4.8))
    }
    if(rate===undefined)return ahead+.001>=minimum?minimum:6
    if(compact&&rate<2)return 6
    // Inertia can carry one swipe past six seconds. Reserve five segments
    // at real-time throughput, and fewer on fast connections.
    return Math.max(minimum,Math.min(6,10.2-4.2*rate))
  }
}

// Pick a rendition once, before requesting any video. Do not replace the
// current source in response to a momentary dip in frame rate or bandwidth.
export function compactFilm(){
  if(location.protocol==='file:'||window.embeddedFilm)return false
  const {connection,deviceMemory:memory,hardwareConcurrency:cores}=navigator
  const pixels=Math.min(innerWidth,innerHeight)*devicePixelRatio
  if(cores<=2||memory<=2||(pixels<=540&&(cores<=4||memory<=4)))return true
  if(/(^|-)2g$|^3g$/.test(connection?.effectiveType))return true
  // Fresh profiles may report a conservative default even on a fast
  // connection. Confirm it against actual document latency before preload.
  const nav=performance.getEntriesByType('navigation')[0]
  if(connection?.downlink>0&&connection.downlink<5&&
    (connection.downlink>=2.4||connection.rtt>=180||
      (nav&&!nav.workerStart&&nav.responseStart-nav.requestStart>=120)))return true
  // Use measured transfer speed only for non-trivial network samples. Exclude
  // connection setup and cached responses.
  const samples=performance.getEntriesByType('resource').filter(e=>
    e.transferSize>20000&&e.responseEnd-e.responseStart>=100)
  let bytes=0,ms=0
  for(const e of samples){bytes+=e.transferSize;ms+=e.responseEnd-e.responseStart}
  return ms>0&&8*bytes/ms<2400&&connection?.downlink<3
}

// Use physical display pixels, including Retina screens. Keep this decision
// stable through a scroll or a rotation to avoid competing video downloads.
export function filmQuality(){
  if(desktopFilm())return '-1080'
  if(compactFilm())return '-540'
  if(location.protocol==='file:'||window.embeddedFilm)return ''
  const {connection,deviceMemory:memory,hardwareConcurrency:cores}=navigator
  const pixels=Math.max(innerWidth,innerHeight)*devicePixelRatio
  // A flick can cover three or four seconds of film in one second.
  // A fast HTML response is not evidence of sustained video throughput.
  const speed=connection?.downlink||0
  if(pixels<1400||cores<4||memory<4||speed<24||connection?.saveData)return ''
  if(pixels>=3000&&cores>=12&&memory>=8&&speed>=60)return '-2160'
  return '-1080'
}
