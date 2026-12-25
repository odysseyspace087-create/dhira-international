import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { decorate, labelMap } from './decor'
import { makeEnquiry } from './enquiry'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ignoreMobileResize:true})
const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const wide=matchMedia('(min-aspect-ratio: 5/4)')
const compact=matchMedia('(max-height: 530px) and (max-width: 599px), (max-height: 339px)')
const journey=$('.journey'),stage=$('.stage'),bar=$('.mast')
const stories=all('.stories .story'), nav=$('#nav'), menu=$('.menu')
const video=$('.film video'), pins=$('.film-pins'), playButton=$('.play-journey')
const standalone=$('#markets')
const starts=stories.map(s=>Number(s.dataset.start))
const stops=stories.map(s=>Number(s.dataset.stop))
const last=stops.length-1
const duration=24, fps=30
let active=0,still=false,failed=false,trigger,playing=false,frameId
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

function stageTop(){return journey.offsetTop}
function positionAt(seconds){return stageTop()+seconds/duration*(journey.offsetHeight-stage.offsetHeight)}
function target(n){return positionAt(stops[n])}
function scrollToY(y,instant=false){
  window.scrollTo({top:Math.max(0,y), behavior:instant||reduced.matches?'instant':'smooth'})
}
function go(hash,instant=false,record=true) {
  if(!$(hash)) return
  pause()
  toggleMenu(false)
  const top = hash==='#home'?0:hash==='#markets'&&!still?target(last):
    $(hash).getBoundingClientRect().top+scrollY-bar.offsetHeight
  if(record&&location.hash!==hash) history.pushState({},'',hash)
  scrollToY(top,instant)
}
function toggleMenu(open){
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
  go(a.hash)
  const node = a.hash==='#markets'&&!still ? stage : $(a.hash)
  node.tabIndex=-1
  node.focus({preventScroll:true})
})
addEventListener('popstate',()=>go(location.hash||'#home',true,false))
const links=all('#nav a')
const blocks=[$('#spices'),$('#about'),$('#quote')]
let currentLink
function navigation(){
  // The rest of the page is below the fold for the entire pinned sequence.
  // Avoid forcing layout and rewriting navigation on every scroll event.
  let current=active===last?'#markets':'#home'
  if(trigger&&scrollY<=trigger.end){
    if(currentLink===current&&bar.classList.contains('over-film'))return
    bar.classList.add('over-film')
  }else{
    const height=bar.offsetHeight,marker=height+Math.min(innerHeight*.36,250)
    if(still&&standalone.getBoundingClientRect().top<marker)current='#markets'
    for(const b of blocks)if(b.getBoundingClientRect().top<marker)current='#'+b.id
    bar.classList.toggle('over-film',journey.getBoundingClientRect().bottom>=Math.max(height*1.8,innerHeight*.2))
  }
  if(currentLink===current)return
  currentLink=current
  for (const link of links) {
    if(link.hash===current)link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
  }
}
addEventListener('scroll',navigation,{passive:true})

function selectScene(n){
  pause()
  scrollToY(target(n))
}
all('.advance').forEach(button=>button.onclick=()=>selectScene(active+1))
$('.scroll-cue').onclick=()=>active<last?selectScene(active+1):go('#spices')
const syncDestination=makeEnquiry(go)

// Drive the captions from the frame that has reached the viewer. The chapter
// boundaries and the frame for each scene link live beside the copy.
function present(seconds){
  let index=last
  while(index>0 && seconds<starts[index])index--
  if (index!==active){
    active=index
    stage.classList.toggle('markets',active===last)
    stories.forEach((story,i)=>{
      story.inert=i!==active
      story.classList.toggle('current',i===active)
    })
    $('.scroll-caption').textContent=active===last?'Explore spices':'Scroll to explore'
    navigation()
  }
  pins.classList.toggle('interactive',seconds>=22.35)
}

// One outstanding seek at a time. A quick change of direction replaces the
// target without cancelling the frame that is already being decoded.
const playhead={time:0}
let requestedFrame=-1,frameCallback
function watchFrame(){
  if(!video.requestVideoFrameCallback||frameCallback!==undefined)return
  frameCallback=video.requestVideoFrameCallback((_,frame)=>{
    frameCallback=undefined
    if(still||playing)return
    present(frame.mediaTime)
    if(video.seeking||Math.round(frame.mediaTime*fps)!==requestedFrame)watchFrame()
  })
}
function seek(){
  if(still||playing||video.readyState<1||video.seeking)return
  const frame=Math.min(duration*fps-1,Math.max(0,Math.floor(playhead.time*fps)))
  if(frame===requestedFrame)return
  requestedFrame=frame
  // Aim just inside the frame to avoid rounding down to its predecessor.
  const seconds=(frame+.15)/fps
  if(Math.abs(video.currentTime-seconds)<.001)present(video.currentTime)
  else{
    watchFrame()
    video.currentTime=seconds
  }
}
const scrub=gsap.quickTo(playhead,'time',{duration:.22,ease:'power2.out',onUpdate:seek})
function jumpTo(seconds){
  scrub.tween.pause()
  playhead.time=seconds
  seek()
}
function onFrame(){
  if(still||playing||video.seeking)return
  if(!video.requestVideoFrameCallback||requestedFrame===0)present(video.currentTime)
  seek()
}
video.addEventListener('loadedmetadata',seek)
video.addEventListener('loadeddata',onFrame)
video.addEventListener('seeked',onFrame)
video.addEventListener('error',()=>{
  failed=true
  configure()
  if(location.hash==='#markets')go('#markets',true,false)
})

// Guided playback uses the native decoder as the clock. Wheel, touch and
// keyboard input hand control back to the scroll position immediately.
function pause(){
  if(!playing)return
  playing=false
  video.pause()
  cancelAnimationFrame(frameId)
  playhead.time=video.currentTime
  requestedFrame=-1
  playButton.setAttribute('aria-pressed','false')
  playButton.querySelector('span').textContent='Play'
  // A wheel movement can reach the compositor before its event pauses Play.
  // Reconcile it even if ScrollTrigger already saw this position during play.
  requestAnimationFrame(()=>{
    if(!trigger||playing||still)return
    const seconds=duration*Math.min(1,Math.max(0,(scrollY-trigger.start)/(trigger.end-trigger.start)))
    if(Math.abs(seconds-playhead.time)>1/fps)scrub(seconds,playhead.time)
  })
}
function followFilm(){
  if(!playing)return
  if(!video.seeking){
    present(video.currentTime)
    scrollToY(trigger.start+video.currentTime/duration*(trigger.end-trigger.start),true)
  }
  frameId=requestAnimationFrame(followFilm)
}
playButton.onclick=()=>{
  if(playing){pause();return}
  scrub.tween.pause()
  if(video.currentTime>=duration-.1)video.currentTime=0
  playing=true
  playButton.setAttribute('aria-pressed','true')
  playButton.querySelector('span').textContent='Pause'
  video.play().catch(pause)
  followFilm()
}
video.addEventListener('ended',()=>{
  if(!playing)return
  pause()
  present(duration)
  scrollToY(positionAt(duration),true)
})
addEventListener('wheel',pause,{passive:true})
addEventListener('pointerdown',e=>{if(!playButton.contains(e.target))pause()},{passive:true})
addEventListener('touchmove',pause,{passive:true})
addEventListener('keydown',e=>{if(!playButton.contains(e.target)||!['Enter',' '].includes(e.key))pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})

// Only the single-file preview requires unpacking. Cache the small MP4 in
// place of its encoded text so rotating the screen never decodes it twice.
const offlineMovies={}
async function unpack(variant){
  const parts=[]
  let start=performance.now()
  for(const node of all('script[data-film="'+variant+'"]')){
    if(Uint8Array.fromBase64)parts.push(Uint8Array.fromBase64(node.textContent))
    else{
      const binary=atob(node.textContent)
      const bytes=new Uint8Array(binary.length)
      for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
      parts.push(bytes)
    }
    node.remove()
    if(performance.now()-start>8){
      await new Promise(resolve=>setTimeout(resolve,0))
      start=performance.now()
    }
  }
  return new Blob(parts,{type:'video/mp4'})
}
let currentVariant
async function loadFilm(){
  if(still||video.hasAttribute('src'))return
  if(!window.embeddedFilm){
    video.src='assets/web/journey-'+currentVariant+'.mp4'
    return
  }
  playButton.disabled=true
  if(document.readyState==='loading')return
  const variant=currentVariant
  offlineMovies[variant]??=unpack(variant)
  const blob=await offlineMovies[variant]
  if(still||variant!==currentVariant||video.hasAttribute('src'))return
  video.src=URL.createObjectURL(blob)
  playButton.disabled=false
}
if(window.embeddedFilm)document.addEventListener('DOMContentLoaded',loadFilm,{once:true})
function configure(){
  const variant=wide.matches?'wide':'portrait'
  const progress=trigger?.progress
  pause()
  trigger?.kill()
  trigger=undefined
  scrub.tween.pause()
  still=failed||reduced.matches||compact.matches||!!navigator.connection?.saveData
  document.documentElement.classList.toggle('still',still)
  if(still||currentVariant!==variant){
    if(frameCallback!==undefined){
      video.cancelVideoFrameCallback(frameCallback)
      frameCallback=undefined
    }
    currentVariant=variant
    video.poster=window.embeddedFilm?.[variant]||'assets/web/journey-'+variant+'.webp'
    if(video.hasAttribute('src')){
      if(video.src.startsWith('blob:'))URL.revokeObjectURL(video.src)
      video.removeAttribute('src')
      video.load()
      requestedFrame=-1
    }
  }
  if(still){
    prepareStaticMap()
    present(0)
  }else{
    loadFilm()
    if(progress>0&&progress<1)scrollToY(positionAt(progress*duration),true)
    trigger=ScrollTrigger.create({
      trigger:journey,
      start:stageTop,
      end:()=>positionAt(duration),
      onUpdate:self=>{
        // After native play or a resize, resume at the displayed time, even
        // if the last scroll tween finished several chapters earlier.
        if(!playing)scrub(self.progress*duration,scrub.tween.paused()?playhead.time:undefined)
      },
      onRefresh:self=>{if(!playing)jumpTo(self.progress*duration)}
    })
    jumpTo(trigger.progress*duration)
  }
  navigation()
}
reduced.addEventListener('change',configure)
wide.addEventListener('change',configure)
compact.addEventListener('change',configure)
configure()
addEventListener('load',()=>{
  if(['#home','#spices','#quote','#about','#markets'].includes(location.hash))go(location.hash,true,false)
})
