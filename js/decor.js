import { chart, pinPosition, arcControl } from './world'
import { markets, origin } from './content'

const rad = Math.PI / 180
const star = '<path d="M0 -9L2 -2L8 0L2 2L0 9L-2 2L-8 0L-2 -2Z" fill="currentColor" stroke="none"/>'
export function decorate() {
  const dial = document.querySelector('.dial')
  // Keep the two stroke weights in separate paths instead of 176 SVG nodes.
  let majorTicks = '', minorTicks = ''
  for (let n=0; n<180; n++) {
    if (n%45 === 0) continue
    const x = Math.sin(n*2*rad), y = -Math.cos(n*2*rad)
    const start = 'M'+(300+262*x)+','+(300+262*y)
    if (n%5 === 0) majorTicks += start+'l'+(-11*x)+','+(-11*y)
    else minorTicks += start+'l'+(-5*x)+','+(-5*y)
  }
  const ticks = '<path d="'+majorTicks+'" stroke-width="1" opacity=".85"/><path d="'+minorTicks+'" stroke-width=".65" opacity=".64"/>'
  const cardinals = ['N','E','S','W'].map((v,i) => {
    const x=300 + 284*Math.sin(i*90*rad),y=300 - 284*Math.cos(i*90*rad)
    return '<text x="'+x+'" y="'+(y+6)+'">'+v+'</text><g transform="rotate('+i*90+' 300 300) translate(300 36)">'+star+'</g>'
  }).join('')
  dial.innerHTML = '<circle cx="300" cy="300" r="265" stroke-width=".8" opacity=".78"/><circle cx="300" cy="300" r="250" stroke-width=".6" stroke-dasharray="1 4"/>'+ticks+cardinals
}

// The still map fits within the compass. Film controls use the coordinate
// system of each encoded video, including the portion cropped by the stage.
const projectPoint=([x,y])=>[x/452,(y-4)/452]
export const project = (lon,lat) => projectPoint(chart(lon,lat))
const coords=[origin,...markets].map(place=>chart(place.lon,place.lat))
export const points=coords.map(projectPoint)
export const routes=coords.slice(1).map((p,i)=>[
  points[0],projectPoint(arcControl(coords[0],p)),points[i+1]
])
export function initMapPins(layer,still=false){
  markets.forEach((place,i)=>{
    const button=document.createElement('button')
    button.type='button'
    button.className='market'
    button.setAttribute('aria-label',place.name)
    const label=document.createElement('span')
    label.textContent=place.name
    button.append(label)
    function position([x,y],suffix=''){
      button.style.setProperty('--x'+suffix,x*100+'%')
      button.style.setProperty('--y'+suffix,y*100+'%')
    }
    if(still){
      const [x,y]=points[i+1]
      position([.5+x,.5-y])
    }else{
      position(pinPosition(place,true))
      position(pinPosition(place,false),'-wide')
    }
    if(place.lon>85)button.classList.add('east')
    if(place.lon<-70)button.classList.add('west')
    layer.append(button)
  })
}
export function labelMap(parent) {
  initMapPins(parent.querySelector('.map-labels'),true)
  const xy = ([x,y]) => [Math.round(500+x*1000),Math.round(500-y*1000)]
  const dots = points.map((p,i)=>{
    const [x,y]=xy(p)
    return '<circle cx="'+x+'" cy="'+y+'" r="'+(i?10:16)+'" fill="#870e28" stroke="#fff" stroke-width="4"/>'
  }).join('')
  const arcs = routes.map(([a,b,c])=>'<path class="route" d="M'+xy(a)+'Q'+xy(b)+' '+xy(c)+'" fill="none" stroke="#ab7621" stroke-width="4"/>').join('')
  const map = parent.querySelector('.static-map')
  map.innerHTML='<svg viewBox="0 0 1000 1000" aria-hidden="true"><path fill="#e4d1ad" fill-rule="evenodd" stroke="#bb9356" stroke-width="1"/>'+arcs+dots+'</svg>'
  const coastline = map.querySelector('path')
  // Keep the map data out of the initial video page download.
  import('./geography.js').then(({land})=>{
    const coast = land.map(ring=>'M'+ring.map(p=>xy(project(...p))).join('L')+'Z').join(' ')
    coastline.setAttribute('d',coast)
  },()=>{})
}
