import {feature} from 'topojson-client'

// Natural Earth polygons can cross the date line. Close each piece on
// its own side of the map, avoiding a line across the entire ocean.
export function coastlines(world){
  const land=feature(world,world.objects.land).features[0].geometry
  return land.coordinates.flat().flatMap(ring=>{
    const parts=[[]]
    for(const [i,p] of ring.entries()){
      if(i&&Math.abs(p[0]-ring[i-1][0])>180)parts.push([])
      parts[parts.length-1].push(p)
    }
    if(parts.length===1)return parts
    const end=parts.pop()
    parts[0]=end.slice(0,-1).concat(parts[0])
    if(parts.length===1){
      const south=parts[0]
      if(south.every(([,lat])=>lat<-88))return []
      south.push([south[south.length-1][0],-90],[south[0][0],-90])
    }
    return parts.map(path=>[...path,path[0]])
  })
}
