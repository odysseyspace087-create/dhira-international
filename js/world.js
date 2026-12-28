// Normalized positions shared by the offline camera and the live hit targets.
// The chart is slightly narrower towards the poles.
export const chart = (lon,lat) => [lon*(1-.22*(lat/90)**2),lat]
export const chartWidth = portrait => 360/(portrait?.79:.68)
export const chartCentre = portrait => portrait?.318:.355
// Quadratic control point for each illustrative connection on the chart.
export function arcControl([x,y],[u,v]){
  const length=Math.hypot(x-u,y-v)
  const reach=Math.max(-1,Math.min(1,(u-x)/34))
  return [(x+u)/2+(y-v)*reach*.35,(y+v)/2+length*.34]
}
export function pinPosition({lon,lat},portrait){
  const [x,y]=chart(lon,lat)
  const width=chartWidth(portrait)
  return [.5+x/width,chartCentre(portrait)+(12-y)/width*(portrait?9/16:16/9)]
}
