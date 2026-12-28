// Keep the page visible to the decoder, but out of the tab order during startup.
export function createLoader(useStill){
  const root=document.documentElement
  const overlay=document.querySelector('#film-loader')
  const ring=overlay.querySelector('.loader-progress')
  const status=overlay.querySelector('.loader-status')
  const percent=overlay.querySelector('.loader-percent')
  const skip=overlay.querySelector('button')
  const content=document.querySelectorAll('body > :is(.skip,.mast,main,footer)')
  let timeout,offerSkip,previous,activate
  clearTimeout(window.filmGuard)
  if(root.classList.contains('film-loading')){
    for(const node of content)node.inert=true
    skip.onclick=useStill
    offerSkip=setTimeout(()=>skip.hidden=false,3000)
    timeout=setTimeout(useStill,15000)
  }else overlay.remove()

  function release(){
    clearTimeout(timeout)
    clearTimeout(offerSkip)
    root.classList.remove('film-loading')
    for(const node of content)node.inert=false
  }
  function progress(fraction){
    // Re-estimating bandwidth may increase the target partway through.
    const value=fraction===0?0:Math.max(previous||0,Math.min(100,Math.floor(fraction*100)))
    if(value===previous)return
    previous=value
    ring.style.strokeDashoffset=100-value
    percent.textContent=value+'%'
  }
  return {
    get active(){return root.classList.contains('film-loading')},
    progress,
    // Only shown if native playback asks for a gesture or fails to start.
    // The call to play() must run directly inside this button's click.
    activation(action){
      if(!action){
        activate?.remove()
        activate=undefined
        status.hidden=false
      }else if(!activate&&this.active){
        // Hide the counter while the player waits for a tap.
        status.hidden=true
        activate=document.createElement('button')
        activate.type='button'
        activate.className='loader-start'
        activate.textContent='Enable animation'
        activate.onclick=action
        skip.before(activate)
        skip.hidden=false
      }
    },
    dismiss(){
      release()
      overlay.remove()
    },
    ready(){
      // Input is live throughout the existing fade. Nothing waits on a timer.
      progress(1)
      overlay.classList.add('leaving')
      overlay.inert=true
      release()
      const fade=overlay.animate([{opacity:1},{opacity:0}],
        {duration:400,easing:'ease-in-out',fill:'forwards'})
      fade.onfinish=()=>overlay.remove()
    }
  }
}
