import { gsap } from 'gsap/gsap-core'
import { decorate, labelMap, initMapPins } from './decor'
import { makeEnquiry } from './enquiry'
import { createLoader } from './loader'
import { media, filmQuality, openingBuffer, streamFor, appleTouchVideo, desktopFilm } from './media'
import { preloadUHD } from './uhd'
import { startStream } from './stream'
import { enhanceStillFrames } from './film-detail'
import { preparePreview } from './preview'
import { initPriceTicker } from './price-ticker'

// CSS already pins the stage. Only GSAP's numeric playhead tween is needed.
gsap.config({autoSleep:20})
const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const wide=matchMedia('(min-aspect-ratio: 5/4)')
const compact=matchMedia('(max-height: 530px) and (max-width: 599px), (max-height: 339px)')
const journey=$('.journey'),stage=$('.stage'),bar=$('.mast')
const ticker=$('.price-strip'),footer=$('footer')
const stories=all('.stories .story'), nav=$('#nav'), menu=$('.menu')
const video=$('.film video'), pins=$('.film-pins'), playButton=$('.play-journey')
const standalone=$('#markets')
const starts=stories.map(s=>Number(s.dataset.start))
const stops=stories.map(s=>Number(s.dataset.stop))
const last=stops.length-1
const duration=24, fps=30
let active=0,still=false,failed=false,playing=false,frameId
let deferFilm=['#spices','#about','#quote'].includes(location.hash)
const desktop=desktopFilm()
let quality=desktop?'-1080':window.dhiraQuality??filmQuality()
let uhd,player=video
let openingDeadline
const appleVideo=appleTouchVideo()
if(!desktop&&typeof __MEDIA_JSON__==='string')enhanceStillFrames(video)
const loader=createLoader(failFilm)
// Keep the still view as the default for reduced motion. On iOS a visitor
// can explicitly start the film here even after the loader has timed out.
let optedIn=false
const enableFilm=document.createElement('button')
enableFilm.type='button'
enableFilm.className='btn primary'
enableFilm.onclick=()=>{
  failed=false
  optedIn=true
  deferFilm=false
  configure()
  playButton.focus({preventScroll:true})
}
function prepareStaticMap(){
  if(standalone.querySelector('.story'))return
  decorate()
  labelMap(standalone)
  const marketCopy=stories[last].cloneNode(true)
  marketCopy.inert=false
  marketCopy.classList.add('current')
  standalone.prepend(marketCopy)
  syncDestination()
}
$('#year').textContent=new Date().getFullYear()

function positionAt(seconds){return start+seconds/duration*span}
function target(n){return positionAt(stops[n])}
function scrollToY(y,instant=false){
  window.scrollTo({top:Math.max(0,y), behavior:instant||reduced.matches?'instant':'smooth'})
}
function go(hash,{instant=false,record=true,fromHeader=false}={}) {
  if(!$(hash)) return
  if((hash==='#home'||hash==='#markets')&&deferFilm){
    deferFilm=false
    loadFilm()
  }
  toggleMenu(false)
  if(record&&location.hash!==hash) history.pushState({},'',hash)
  pause()
  if(holdingMap){
    if(hash==='#home')return finishReturn()
    if(hash==='#markets')releaseMap()
  }
  const edge=start+span
  if(hash==='#home'||(hash==='#markets'&&!still)){
    const scene=hash==='#home'?0:last
    if(fromHeader&&!still&&scrollY>edge+1){
      // Reveal just the requested frame while scrolling up through the page.
      landing=scene
      jumpTo(stops[scene])
      scrollToY(edge)
      return
    }
    return selectScene(scene,instant||fromHeader)
  }
  const section=$(hash)
  const top=section.getBoundingClientRect().top+scrollY-bar.offsetHeight-
    (blocks.includes(section)?ticker.offsetHeight:0)
  // A direct visit to the catalogue defers the movie. Have its opening
  // image ready for the first upward scroll even on a slow connection.
  if(hash==='#spices'&&!still)prepareReturn()
  if(!still&&span&&scrollY<edge){
    // The pinned stage looks identical anywhere along its travel. Move to
    // its exit without seeking, then scroll only the visible page distance.
    stopScrub()
    progress=1
    previousY=edge
    // Allow for fractional scroll offsets on scaled displays.
    scrollToY(edge+1,true)
  }
  scrollToY(top,instant)
}
function toggleMenu(open){
  if(nav.classList.contains('visible')===open)return
  nav.classList.toggle('visible',open)
  menu.setAttribute('aria-expanded',open)
  menu.setAttribute('aria-label',open?'Close menu':'Open menu')
}
menu.onclick=()=>toggleMenu(!nav.classList.contains('visible'))
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&nav.classList.contains('visible')){toggleMenu(false);menu.focus()}
})
document.addEventListener('click',e=>{
  if(!bar.contains(e.target)) toggleMenu(false)
  const a=e.target.closest('a[href^="#"]')
  if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  go(a.hash,{fromHeader:bar.contains(a)})
  const node = a.hash==='#markets'&&!still ? stage : $(a.hash)
  node.tabIndex=-1
  node.focus({preventScroll:true})
})
const restorePosition={instant:true,record:false}
addEventListener('popstate',()=>go(location.hash||'#home',restorePosition))
const links=all('#nav a')
const blocks=[$('#spices'),$('#about'),$('#quote')]
let currentLink,start=0,span=0,progress=0,overEnd=0,marketTop=0
let thresholds=[],previousY=0,spicesTop=0,landing=null
let holdingMap=false,preparedVariant,fade
const mapStill=new Image()
mapStill.alt=''
mapStill.className='map-still'
mapStill.fetchPriority='low'
mapStill.onload=()=>{if(holdingMap)jumpTo(0)}
function prepareReturn(){
  if(preparedVariant===currentVariant)return
  preparedVariant=currentVariant
  mapStill.src=window.embeddedFilm?.[currentVariant+'Map']||media('journey-'+currentVariant+'-map.webp')
  if(!video.poster)showPoster()
}

// When changing the pinned distance, keep the visible catalogue at the
// exact same viewport offset. Only the unseen part above it changes size.
function setReturnLayout(hold){
  const gap=scrollY-start-span
  holdingMap=hold
  journey.classList.toggle('returning',hold)
  measure()
  return gap
}
function beginReturn(){
  pause()
  stopScrub()
  prepareReturn()
  fade?.cancel()
  pins.before(mapStill)
  const gap=setReturnLayout(true)
  // A large upward fling can already be inside the pinned scene.
  previousY=start+span+Math.max(-span/2,gap)
  scrollToY(previousY,true)
  progress=stops[last]/duration
  present(stops[last])
  jumpTo(stops[last])
  if(deferFilm){deferFilm=false;loadFilm()}
}
function releaseMap(){
  const gap=setReturnLayout(false)
  mapStill.remove()
  previousY=gap>0?start+span+gap:target(last)
  scrollToY(previousY,true)
  progress=progressAt(previousY)
}
function finishReturn(){
  setReturnLayout(false)
  // Keep the outgoing map in its own crop while the video changes to the
  // opening composition underneath. No intermediate video seeks.
  stage.append(mapStill)
  selectScene(0,true)
  if(reduced.matches||!mapStill.naturalWidth){mapStill.remove();return}
  fade=mapStill.animate([{opacity:1},{opacity:0}],{duration:520,easing:'ease-in-out'})
  fade.onfinish=()=>{mapStill.remove();fade=undefined}
}
function progressAt(y){return span?Math.min(1,Math.max(0,(y-start)/span)):0}

// Read section geometry together on layout changes. No section measurements
// or forced layout inside the scroll handler, including below the film.
function measure(){
  const oldSpan=span
  start=journey.offsetTop
  span=journey.offsetHeight-stage.offsetHeight
  const barHeight=bar.offsetHeight
  const priceHeight=ticker.offsetHeight
  const footerHeight=footer.offsetHeight
  const marker=barHeight+Math.min(innerHeight*.36,250)
  const y=scrollY
  previousY=y
  marketTop=standalone.getBoundingClientRect().top+y-marker
  thresholds=blocks.map(b=>b.getBoundingClientRect().top+y-marker-priceHeight)
  spicesTop=thresholds[0]+marker-barHeight
  overEnd=start+journey.offsetHeight-Math.max(barHeight*1.8,innerHeight*.2)
  const style=document.documentElement.style
  if(style.getPropertyValue('--price-height')!==priceHeight+'px')style.setProperty('--price-height',priceHeight+'px')
  if(style.getPropertyValue('--footer-height')!==footerHeight+'px')style.setProperty('--footer-height',footerHeight+'px')
  if(!still&&!holdingMap&&!mapStill.isConnected&&span!==oldSpan&&!playing){
    progress=progressAt(y)
    jumpTo(progress*duration)
  }
  navigation(y)
}
function navigation(y=scrollY){
  let current=active===last?'#markets':'#home'
  if(still||y>start+span){
    if(still&&y>marketTop)current='#markets'
    for(let i=0;i<blocks.length;i++)if(y>thresholds[i])current='#'+blocks[i].id
  }
  bar.classList.toggle('over-film',y<=overEnd)
  if(currentLink===current)return
  currentLink=current
  for (const link of links) {
    if(link.hash===current)link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
  }
}
function onScroll(){
  if(document.hidden)return
  const y=scrollY
  // Use the actual top of Our Spices, including when the user has seen
  // only part of it and its navigation link hasn't become active yet.
  const returning=previousY>start+span+1&&y<previousY&&y<spicesTop-1
  previousY=y
  if(landing!==null){
    if(y<=start+span+1)return selectScene(landing,true)
    return navigation(y)
  }
  if(holdingMap){
    if(y<=start+.5)return finishReturn()
    // If the visitor goes back into the catalogue, restore normal page
    // navigation without shifting the section under their pointer.
    if(y>=spicesTop-.5)return releaseMap()
    return navigation(y)
  }
  if(!still&&returning){
    if(y<=start+.5)return go('#home',restorePosition)
    return beginReturn()
  }
  navigation(y)
  if(still)return
  if(deferFilm&&y<=start+span+innerHeight*.5){
    deferFilm=false
    loadFilm()
  }
  const next=progressAt(y)
  if(next===progress)return
  if(next>.8)prepareReturn()
  progress=next
  if(!playing)scrubTo(next*duration)
}
addEventListener('scroll',onScroll,{passive:true})

function selectScene(n,instant=false){
  pause()
  // Home and explicit scene links from below the film must bypass both
  // browser smooth scrolling and the scrub tween between distant frames.
  if(!instant&&n!==0&&scrollY<=start+span)return scrollToY(target(n))
  scrollToY(n===0?0:target(n),true)
  previousY=scrollY
  progress=progressAt(previousY)
  if(n===0)present(0)
  jumpTo(progress*duration)
  navigation(previousY)
}
all('.advance').forEach(button=>button.onclick=()=>selectScene(active+1))
$('.scroll-cue').onclick=()=>active<last?selectScene(active+1):go('#spices')
initMapPins(pins)
const syncDestination=makeEnquiry(go,selectScene)

// Drive the captions from the frame that has reached the viewer. The chapter
// boundaries and the frame for each scene link live beside the copy.
function present(seconds){
  if(holdingMap)seconds=stops[last]
  let index=last
  while(index>0 && seconds<starts[index])index--
  if (index!==active){
    stories[active].inert=true
    stories[active].classList.remove('current')
    active=index
    stage.classList.toggle('markets',active===last)
    stories[active].inert=false
    stories[active].classList.add('current')
    $('.scroll-caption').textContent=active===last?'Explore spices':'Scroll to explore'
    navigation()
  }
  const inactive=seconds<23
  if(pins.inert!==inactive){
    pins.inert=inactive
    pins.classList.toggle('interactive',!inactive)
  }
}

// One outstanding seek at a time. A quick change of direction replaces the
// target without cancelling the frame that is already being decoded.
const playhead={time:0}
let requestedFrame=-1,frameCallback,warming=false,preview
let seekStart=0,meanSeek=0,slowDecoder=false
function watchFrame(){
  // Paused WebKit seeks can finish without a compositor frame callback.
  if(appleVideo||!video.requestVideoFrameCallback||frameCallback!==undefined)return
  frameCallback=video.requestVideoFrameCallback((_,frame)=>{
    frameCallback=undefined
    if(still||playing)return
    const current=Math.round(frame.mediaTime*fps)===requestedFrame
    if(!preview?.active&&(current||scrubbing()))present(frame.mediaTime)
    if(video.seeking||!current)watchFrame()
  })
}
function seek(settled=false){
  if(still||playing||warming||waitingForPlay()||document.hidden||video.readyState<1)return
  let frame=Math.min(duration*fps-1,Math.max(0,Math.floor(playhead.time*fps)))
  if(frame!==requestedFrame)uhd?.moving()
  // Only send the final position to the network when the local copy is
  // already showing this part of the timeline. Resume HD as soon as it lands.
  if(preview?.follow((frame+.15)/fps)&&!settled)return
  // Leave a normal seek alone. A fling ending far from an unbuffered seek
  // can redirect it once, instead of issuing a new range request every tick.
  if(video.seeking){
    const delta=Math.abs(frame-requestedFrame)
    if(delta<fps&&(!settled||delta<2))return
    if(!settled){
      if(video.readyState>=2||performance.now()-seekStart<250)return
      // A stalled intermediate seek should never hold up a reversal.
      frame=Math.min(duration*fps-1,Math.floor(progress*duration*fps))
    }
  }
  // A slow decoder can land on a nearby keyframe during fast travel. Always
  // resolve to the exact 30 fps target on the final update.
  if(slowDecoder&&!settled&&Math.abs(frame-requestedFrame)>4&&scrubbing()){
    const interval=stopStream&&quality==='-1080'?12:6
    frame=Math.min(duration*fps-interval,Math.round(frame/interval)*interval)
  }
  if(frame===requestedFrame){
    if(preview?.active&&!video.seeking&&video.readyState>=2){
      preview.hide()
      present(video.currentTime)
    }
    return
  }
  requestedFrame=frame
  // Aim just inside the frame to avoid rounding down to its predecessor.
  const seconds=(frame+.15)/fps
  if(Math.abs(video.currentTime-seconds)<.001||(appleVideo&&frame===0&&video.currentTime<1/fps)){
    preview?.hide()
    present(video.currentTime)
  }else{
    watchFrame()
    seekStart=performance.now()
    video.currentTime=seconds
  }
}
// A wheel benefits from interpolation. Phone swipes already arrive with
// native inertia, so keep only the latest target while the decoder is busy.
const scrub=desktop&&gsap.quickTo(playhead,'time',{duration:.12,ease:'power2.out',onUpdate:seek,onComplete:()=>seek(true)})
let settleTimer
function scrubbing(){return desktop?scrub.tween.isActive():settleTimer!==undefined}
function stopScrub(){
  if(desktop)scrub.tween.pause()
  else {clearTimeout(settleTimer);settleTimer=undefined}
}
function settleSwipe(){
  settleTimer=undefined
  seek(true)
}
function scrubTo(seconds){
  if(desktop)return scrub(seconds,scrub.tween.paused()?playhead.time:undefined)
  // Pixel rounding can put consecutive swipe samples just to either side
  // of a frame boundary. Pick the nearest frame instead of repeating one
  // and then skipping the next. Explicit chapter jumps retain their stops.
  playhead.time=Math.min(duration,(Math.round(seconds*fps)+.01)/fps)
  clearTimeout(settleTimer)
  settleTimer=setTimeout(settleSwipe,100)
  seek()
}
function jumpTo(seconds){
  stopScrub()
  // The still covers the decoder while we prepare the opening. Avoid
  // interrupting a half-downloaded film to fetch the last segment. Use
  // the actual video map as a fallback until the image has loaded.
  playhead.time=holdingMap&&mapStill.complete&&mapStill.naturalWidth?0:seconds
  seek(true)
}
let bufferTarget,stopStream
let priming,activationTimer,preloadTimer
// Deep links and rotation have no loading screen. Even when autoplay is
// denied, the native player may already be able to decode paused seeks.
function waitingForPlay(){
  return priming&&(loader.active||!video.paused)
}
function clearPriming(){
  clearTimeout(preloadTimer)
  clearTimeout(activationTimer)
  if(!priming)return
  document.removeEventListener('touchend',priming)
  loader.activation(null)
  priming=undefined
}
// iOS may load only metadata for a paused MP4. Briefly start muted inline
// playback, then hand control straight back to the scroll playhead.
function primeAppleVideo(){
  if(!appleVideo)return
  function offerGesture(){
    if(priming!==start)return
    if(loader.active)loader.activation(start)
    else{
      document.addEventListener('touchend',start,{once:true,passive:true})
      seek(true)
    }
  }
  function start(){
    if(priming!==start)return
    video.play().catch(offerGesture)
  }
  priming=start
  activationTimer=setTimeout(offerGesture,2500)
  video.load()
  start()
}
video.addEventListener('playing',()=>{
  preview?.hide()
  if(!priming||video.paused)return
  clearPriming()
  video.pause()
  warming=false
  seek(true)
  checkBuffer()
})
// Measure only the range containing the frame we will actually show.
function checkBuffer(){
  if(!still&&(preview&&!preview.active||desktop&&!uhd)){
    const ranges=video.buffered
    if(ranges.length===1&&ranges.start(0)<.01&&ranges.end(0)>duration-.01){
      preview?.dispose()
      preview=undefined
      if(desktop&&!uhd&&typeof __MEDIA_JSON__==='string'&&video.readyState>=2){
        uhd=preloadUHD(video,currentVariant,endPlayback,clip=>{if(player===clip)pause()})
      }
    }
  }
  if(!loader.active||still||!video.hasAttribute('src'))return
  const ranges=video.buffered
  const origin=warming?playhead.time:video.currentTime
  let ahead=0
  for(let i=0;i<ranges.length;i++){
    if(ranges.start(i)<=origin+.01&&ranges.end(i)>origin)
      ahead=ranges.end(i)-origin
  }
  const target=Math.min(bufferTarget(ahead,performance.now()),duration-origin)
  if(!window.embeddedFilm&&target>0&&ahead>0)loader.progress(Math.min(.99,ahead/target))
  if(warming||priming||video.seeking||requestedFrame<0||video.readyState<2)return
  // Native mobile players may cap preload. A MediaSource can be idle
  // between chunks even while the next fetch is running.
  // The complete local preview covers any missing range. A usable opening
  // also beats dropping to a still if both network requests stall.
  const covered=preview?.ready&&ahead>0
  if(covered||ahead+.001>=target||(!stopStream&&video.networkState===video.NETWORK_IDLE)||location.protocol==='file:'||window.embeddedFilm){
    clearTimeout(preloadTimer)
    clearTimeout(openingDeadline)
    loader.ready()
  }else if(appleVideo){
    // A paused iPhone can suspend its native preloader below our requested
    // reserve without entering NETWORK_IDLE. Keep the usable decoded frame.
    clearTimeout(preloadTimer)
    preloadTimer=setTimeout(()=>{
      if(loader.active&&!warming&&!priming&&!video.seeking&&video.readyState>=2)loader.ready()
    },1500)
  }
}
video.addEventListener('progress',checkBuffer)
video.addEventListener('suspend',checkBuffer)
video.addEventListener('canplay',checkBuffer)
// Keep measuring through a pending seek. A waiting event commonly fires
// while an expensive frame is decoding, even on a fully buffered track.
function onFrame(){
  if(still||playing||waitingForPlay()||video.seeking||video.readyState<2)return
  if(priming)clearPriming()
  if(seekStart){
    meanSeek=.8*meanSeek+.2*Math.min(100,performance.now()-seekStart)
    if(meanSeek>31)slowDecoder=true
    else if(meanSeek<17)slowDecoder=false
    seekStart=0
  }
  warming=false
  // The main decoder can catch up mid-gesture when reversing into a
  // downloaded section. Hand off within one preview frame of the target.
  if(preview?.active&&Math.abs(video.currentTime-playhead.time)<1/15){
    preview.hide()
    present(video.currentTime)
  }
  // A paused jump can finish without another compositor callback.
  if(!preview?.active&&(appleVideo||!video.requestVideoFrameCallback||requestedFrame===0||!scrubbing()))present(video.currentTime)
  seek(!scrubbing())
  checkBuffer()
}
video.addEventListener('loadedmetadata',()=>{
  if(waitingForPlay())return
  // Decode through the first group of six frames behind the compass. onFrame
  // then seeks back to the actual scroll position before revealing the film.
  if(warming)video.currentTime=5.15/fps
  else seek()
})
video.addEventListener('loadeddata',onFrame)
video.addEventListener('seeked',onFrame)
function failFilm(){
  failed=true
  configure()
  if(location.hash==='#markets')go('#markets',restorePosition)
}
video.addEventListener('error',()=>{
  if(video.error&&enhanced())retryHD()
  else if(stopStream&&video.error)retryNative()
  else failFilm()
})

// Guided playback uses the native decoder as the clock. Wheel, touch and
// keyboard input hand control back to the scroll position immediately.
function pause(){
  landing=null
  if(!playing)return
  playing=false
  player.pause()
  if(player.cancelVideoFrameCallback)player.cancelVideoFrameCallback(frameId)
  else cancelAnimationFrame(frameId)
  playhead.time=player.currentTime
  requestedFrame=-1
  if(player!==video){
    player=video
    seek(true)
  }
  playButton.setAttribute('aria-pressed','false')
  playButton.querySelector('span').textContent='Play'
  // A wheel movement can reach the compositor before its event pauses Play.
  // Reconcile it even if ScrollTrigger already saw this position during play.
  requestAnimationFrame(()=>{
    if(playing||still||holdingMap||document.hidden||landing!==null||scrollY>=start+span)return
    const seconds=duration*progressAt(scrollY)
    if(Math.abs(seconds-playhead.time)>1/fps)scrubTo(seconds)
  })
}
function followFilm(_,frame){
  if(!playing)return
  if(!player.seeking){
    const time=frame?.mediaTime??player.currentTime
    present(time)
    scrollToY(positionAt(time),true)
  }
  frameId=player.requestVideoFrameCallback?.(followFilm)??requestAnimationFrame(followFilm)
}
playButton.onclick=()=>{
  if(playing){pause();return}
  if(holdingMap)finishReturn()
  clearPriming()
  stopScrub()
  player=uhd?.player()??video
  if(player.currentTime>=duration-.1)player.currentTime=0
  playing=true
  playButton.setAttribute('aria-pressed','true')
  playButton.querySelector('span').textContent='Pause'
  player.play().catch(pause)
  followFilm()
}
function endPlayback(){
  if(!playing)return
  pause()
  present(duration)
  scrollToY(positionAt(duration),true)
}
video.addEventListener('ended',endPlayback)
addEventListener('wheel',pause,{passive:true})
addEventListener('pointerdown',e=>{if(!playButton.contains(e.target))pause()},{passive:true})
addEventListener('touchmove',pause,{passive:true})
addEventListener('keydown',e=>{if(!playButton.contains(e.target)||!['Enter',' '].includes(e.key))pause()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    pause()
    stopScrub()
  }else if(!still){
    progress=holdingMap?stops[last]/duration:progressAt(scrollY)
    jumpTo(progress*duration)
    checkBuffer()
  }
})

// Only the single-file preview requires unpacking. Cache the small MP4 in
// place of its encoded text so rotating the screen never decodes it twice.
const offlineMovies={}
async function unpack(variant){
  const parts=[]
  let start=performance.now()
  const nodes=all('script[data-film="'+variant+'"]')
  for(const node of nodes){
    if(Uint8Array.fromBase64)parts.push(Uint8Array.fromBase64(node.textContent))
    else{
      const binary=atob(node.textContent)
      const bytes=new Uint8Array(binary.length)
      for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
      parts.push(bytes)
    }
    node.remove()
    if(loader.active&&currentVariant===variant)loader.progress(parts.length/nodes.length)
    if(performance.now()-start>8){
      await new Promise(resolve=>setTimeout(resolve,0))
      start=performance.now()
    }
  }
  return new Blob(parts,{type:'video/mp4'})
}
let currentVariant
function unloadFilm(){
  clearTimeout(openingDeadline)
  uhd?.dispose()
  uhd=undefined
  preview?.dispose()
  preview=undefined
  if(priming)video.pause()
  clearPriming()
  stopStream?.()
  stopStream=undefined
  if(frameCallback!==undefined){
    video.cancelVideoFrameCallback(frameCallback)
    frameCallback=undefined
  }
  if(video.src.startsWith('blob:'))URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
  video.load()
  requestedFrame=-1
  seekStart=0
}
function retryNative(){
  if(!stopStream)return
  const local=preview?.takeURL()
  pause()
  unloadFilm()
  // A compact stream can stall before delivering even its first fragment.
  // Prefer the complete copy already on the device to another network retry.
  if(local){
    warming=loader.active
    bufferTarget=openingBuffer(false)
    video.src=local
  }else loadFilm(true)
}
function enhanced(){
  // A desktop retry must always keep the original Full HD floor.
  return !desktop&&(quality==='-2160'||quality==='-1080')
}
// A fast connection estimate doesn't guarantee a smooth 4K decode. A real
// decoder error or a stalled opening gets a single retry at the lighter HD
// resolution before the existing native-player and still-image fallbacks.
function retryHD(){
  if(still||!enhanced())return
  pause()
  unloadFilm()
  quality=''
  loadFilm()
}
async function loadFilm(nativeOnly=false){
  if(still||video.hasAttribute('src'))return
  const variant=currentVariant
  if(appleVideo){
    video.defaultMuted=true
    video.muted=true
    video.playsInline=true
  }
  warming=loader.active
  if(warming)loader.progress(0)
  if(!window.embeddedFilm){
    if(enhanced()&&!streamFor('journey-'+variant+quality+'.mp4'))quality=''
    const name='journey-'+variant+quality+'.mp4'
    const stream=streamFor(name)
    if(warming&&enhanced()&&!appleVideo){
      openingDeadline=setTimeout(()=>{if(loader.active)retryHD()},5500)
    }
    if(!nativeOnly&&!appleVideo)stopStream=startStream(video,stream,duration,checkBuffer,retryNative,loader,()=>preview?.prime())
    if(stopStream&&warming){
      if(!desktop)preview=preparePreview(video,variant,present,()=>{
        seek(!scrubbing())
        checkBuffer()
      })
      if(!enhanced()){
        openingDeadline=setTimeout(()=>{
          if(loader.active&&!warming&&!video.seeking&&video.readyState>=2&&requestedFrame>=0)loader.ready()
          else if(loader.active&&preview?.ready)retryNative()
        },desktop?9500:5500)
      }
    }
    bufferTarget=openingBuffer(stopStream&&stream,quality==='-540')
    if(!stopStream){
      video.src=media(name)
      primeAppleVideo()
    }
    return
  }
  bufferTarget=openingBuffer(false)
  playButton.disabled=true
  if(document.readyState==='loading')return
  offlineMovies[variant]??=unpack(variant)
  const blob=await offlineMovies[variant].catch(()=>null)
  if(still||variant!==currentVariant||video.hasAttribute('src'))return
  if(!blob?.size)return failFilm()
  video.src=URL.createObjectURL(blob)
  primeAppleVideo()
  playButton.disabled=false
}
if(window.embeddedFilm)document.addEventListener('DOMContentLoaded',()=>{
  if(!deferFilm)loadFilm()
},{once:true})
function showPoster(){
  video.poster=window.embeddedFilm?.[currentVariant]||media('journey-'+currentVariant+'.webp')
}
function configure(){
  const variant=wide.matches?'wide':'portrait'
  const previous=still?0:progress
  pause()
  stopScrub()
  still=failed||compact.matches||(!optedIn&&(reduced.matches||!!navigator.connection?.saveData))
  document.documentElement.classList.toggle('still',still)
  if(appleVideo&&still&&!compact.matches){
    enableFilm.textContent=failed?'Retry animation':'Enable animation'
    stories[0].querySelector('.actions').append(enableFilm)
  }else enableFilm.remove()
  if(still||currentVariant!==variant){
    warming=false
    seekStart=meanSeek=0
    slowDecoder=false
    currentVariant=variant
    // On full-size streams, paint the same opening still while the decoder
    // warms up. Compact streams keep all available bandwidth for the film.
    if(still||(!deferFilm&&(!loader.active||window.dhiraOpening?.poster)))showPoster()
    if(video.hasAttribute('src'))unloadFilm()
  }
  if(still){
    if(holdingMap)releaseMap()
    if(loader.active)loader.dismiss()
    prepareStaticMap()
    present(0)
    measure()
  }else{
    if(!deferFilm)loadFilm()
    // On a fresh home visit ResizeObserver supplies the first measurements
    // after layout. Rotation and deep links need their coordinates now.
    if(!span&&loader.active&&(!location.hash||location.hash==='#home'))return
    measure()
    if(holdingMap)prepareReturn()
    else if(previous>0&&previous<1)scrollToY(positionAt(previous*duration),true)
    progress=holdingMap?stops[last]/duration:progressAt(scrollY)
    jumpTo(progress*duration)
  }
}
reduced.addEventListener('change',()=>{optedIn=false;configure()})
wide.addEventListener('change',configure)
compact.addEventListener('change',configure)
configure()
if(typeof __MEDIA_JSON__==='string'&&'serviceWorker'in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/navigation-worker.js').catch(()=>{})
}
initPriceTicker(ticker)
const layout=new ResizeObserver(measure)
for(const el of [journey,stage,bar,standalone,ticker,footer,...blocks])layout.observe(el)
addEventListener('load',()=>{
  if(['#home','#spices','#quote','#about','#markets'].includes(location.hash))go(location.hash,restorePosition)
})
