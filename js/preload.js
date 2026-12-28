import {appleTouchVideo,filmQuality} from './media'

// Run in the production head, after the viewport and motion preferences
// are known. Use the same selection in the player so no other film starts.
if(document.documentElement.classList.contains('film-loading')&&window.MediaSource&&!appleTouchVideo()){
  const variant=matchMedia('(min-aspect-ratio: 5/4)').matches?'wide':'portrait'
  const key='dhira-opening-'+variant
  let suffix=filmQuality(),returning=false
  if(!__OPENINGS__[variant+suffix])suffix=''
  // A slow HTML revalidation says little about cached video. Reuse the
  // successful rendition briefly when the same opening is still deployed.
  try{
    const last=JSON.parse(localStorage.getItem(key))
    if(last&&last.until>Date.now()){
      if(suffix==='-540'&&last.href===__OPENINGS__[variant].href)suffix=''
      returning=last.href===__OPENINGS__[variant+suffix].href
    }
  }catch{} // Storage may be disabled.
  window.dhiraQuality=suffix
  const compact=suffix==='-540'
  const {codec,href,poster}=__OPENINGS__[variant+suffix]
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
