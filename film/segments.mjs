import { createFile } from 'mp4box'

// Repackage the existing 30 fps H.264 samples without encoding them again.
export function segmentFilm(bytes,gop=6){
  const frames=36, fps=30
  const file=createFile(true)
  file.onError=(kind,message)=>{throw Error(kind+': '+message)}
  const source=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  source.fileStart=0
  file.appendBuffer(source)
  const [track]=file.getInfo().videoTracks
  const samples=file.getTrackSamplesInfo(track.id)
  if(samples.length!==24*fps||samples.some((s,i)=>
    s.cts!==s.dts||s.dts*fps!==i*track.timescale||s.duration*fps!==track.timescale||
    s.is_sync!==(i%gop===0)
  ))throw Error('Expected 24 seconds at 30 fps with GOP size '+gop)

  // The high-resolution tracks also supply isolated frames at rest. Keep
  // the AVC decoder configuration and byte boundaries out of the player JS.
  let detail
  if(gop===6&&Math.min(track.video.width,track.video.height)>=1080){
    const box=bytes.indexOf('avcC')-4
    const last=samples.at(-1)
    if(box<0||samples.some((s,i)=>i&&samples[i-1].offset+samples[i-1].size!==s.offset))
      throw Error('Expected a single contiguous AVC video track')
    detail={codec:track.codec,description:bytes.subarray(box+8,box+bytes.readUInt32BE(box)).toString('base64'),
      offsets:[...samples.map(s=>s.offset),last.offset+last.size]}
  }
  const segments=[]
  file.onSegment=(_id,_user,data,end)=>{
    if(end!==(segments.length+1)*frames)throw Error('Unexpected film segment boundary')
    segments.push(Buffer.from(data))
  }
  // MP4Box 2.6's auto-alignment includes the next sync sample in the
  // preceding segment. The validated GOPs already start at each boundary.
  file.setSegmentOptions(track.id,null,{nbSamples:frames,rapAlignement:false})
  const init=Buffer.from(file.initializeSegmentation().buffer)
  file.start()
  file.flush()
  if(segments.length*frames!==samples.length)throw Error('Incomplete film segmentation')
  segments[0]=Buffer.concat([init,segments[0]])
  return {width:track.video.width,height:track.video.height,codec:track.codec,seconds:frames/fps,segments,detail}
}
