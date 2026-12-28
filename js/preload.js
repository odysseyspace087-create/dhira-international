import {appleTouchVideo,compactFilm} from './media'

// Run in the production head, after the viewport and motion preferences
// are known. Use the same selection in the player so no other film starts.
if(document.documentElement.classList.contains('film-loading')&&window.MediaSource&&!appleTouchVideo()){
  const variant=matchMedia('(min-aspect-ratio: 5/4)').matches?'wide':'portrait'
  const key='dhira-opening-'+variant
  let compact=compactFilm(),returning=false
  // A slow HTML revalidation says little about cached video. Reuse the
  // successful rendition briefly when the same opening is still deployed.
  try{
    const last=JSON.parse(localStorage.getItem(key))
    if(last&&last.until>Date.now()){
      if(last.href===__OPENINGS__[variant].href){
        compact=false
        returning=true
      }
      if(last.href===__OPENINGS__[variant+'-540'].href){
        compact=true
        returning=true
      }
    }
  }catch{} // Storage may be disabled.
  window.dhiraCompact=compact
  const {codec,href,poster}=__OPENINGS__[variant+(compact?'-540':'')]
  if(MediaSource.isTypeSupported('video/mp4; codecs="'+codec+'"')){
    if(poster){
      const image=document.createElement('link')
      image.rel='preload'
      image.as='image'
      image.fetchPriority='high'
      image.href=poster
      document.head.append(image)
    }
    const link=document.createElement('link')
    link.rel='preload'
    link.as='fetch'
    link.crossOrigin='anonymous'
    // Discover the stream early, but let the logo, styles and player arrive first.
    link.fetchPriority=compact?'low':'high'
    link.href=href
    window.dhiraOpening={href,key,returning,poster,start:performance.now()}
    if(!compact||!returning)document.head.append(link)
  }
}
