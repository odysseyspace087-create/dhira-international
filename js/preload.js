import {compactFilm} from './media'

// Run in the production head, after the viewport and motion preferences
// are known. Use the same selection in the player so no other film starts.
if(document.documentElement.classList.contains('film-loading')&&window.MediaSource){
  const compact=window.dhiraCompact=compactFilm()
  const {codec,href}=__OPENINGS__[
    (matchMedia('(min-aspect-ratio: 5/4)').matches?'wide':'portrait')+(compact?'-540':'')
  ]
  if(MediaSource.isTypeSupported('video/mp4; codecs="'+codec+'"')){
    const link=document.createElement('link')
    link.rel='preload'
    link.as='fetch'
    link.crossOrigin='anonymous'
    // Discover the stream early, but let the logo, styles and player arrive first.
    link.fetchPriority=compact?'low':'high'
    link.href=href
    window.dhiraOpening={href,start:performance.now()}
    document.head.append(link)
  }
}
