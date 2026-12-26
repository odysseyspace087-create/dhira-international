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

// Use the same projected coordinates for the fallback map and the WebGL meshes.
export const project = (lon,lat) => [(lon-72.25)*.01455,(lat-20)*.0154]
export const points = [origin,...markets].map(place=>project(place.lon,place.lat))
// Schematic trade connections, including the turn through the Strait of Hormuz.
// The lead-in from the compass and final market markers are on land.
export const routes = [
  [[72.6,18.1],[69.7,17.45],[64.4,18.4],[60.9,21.1],[58.9,24.4],[56.65,26.6],[55.28,26.5]],
  [[84.3,17.1],[86.96,16.4],[89.35,17.22],[90.94,19.36],[91.15,21.55]]
].map((corners,i)=>[points[0],...corners.map(p=>project(...p)),points[i+1]])
export function labelMap(parent) {
  const layer = parent.querySelector('.map-labels')
  const labels = [origin,...markets].map((p,i) => {
    const span = document.createElement('span')
    span.textContent = p.name
    const [x,y]=points[i]
    span.style.left = (50+100*x)+'%'
    span.style.top = (50-100*y)+'%'
    span.className = i===0?'origin':'market'
    layer.append(span)
    return span
  })
  const xy = p => [500+p[0]*1000,500-p[1]*1000]
  const dots = points.map(p=>'<circle cx="'+xy(p)[0]+'" cy="'+xy(p)[1]+'" r="10" fill="#870e28" stroke="#fff" stroke-width="4"/>').join('')
  const arcs = routes.map(path=>'<path class="route" d="M'+path.map(xy).join(' L')+'" fill="none" stroke-linejoin="round" stroke="#ab7621" stroke-width="4"/>').join('')
  const map = parent.querySelector('.static-map')
  map.innerHTML='<svg viewBox="0 0 1000 1000"><path fill="#e4d1ad" stroke="#bb9356" stroke-width="1"/>'+arcs+dots+'</svg>'
  const coastline = map.querySelector('path')
  // Keep routes and market controls usable even if the coastline cannot load.
  import('./geography.js').then(({land})=>{
    const coast = land.map(ring=>'M'+ring.map(p=>xy(project(...p)).join(',')).join('L')+'Z').join(' ')
    coastline.setAttribute('d',coast)
  },()=>{})
  return labels
}
