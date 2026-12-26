import {compactFilm} from './media'

// Run in the production head, after the viewport and motion preferences
// are known. Use the same selection in the player so no other film starts.
if(document.documentElement.classList.contains('film-loading')&&window.MediaSource){
  const compact=window.dhiraCompact=compactFilm()
  const {codec,urls}=__OPENINGS__[
    (matchMedia('(min-aspect-ratio: 5/4)').matches?'wide':'portrait')+(compact?'-540':'')
  ]
  if(MediaSource.isTypeSupported('video/mp4; codecs="'+codec+'"')){
    for(const [i,href] of urls.entries()){
      const link=document.createElement('link')
      link.rel='preload'
      link.as='fetch'
      link.crossOrigin='anonymous'
      link.fetchPriority=i?'low':'high'
      link.href=href
      document.head.append(link)
    }
  }
}
