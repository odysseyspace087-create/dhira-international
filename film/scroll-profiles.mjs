// Short closed GOPs keep reverse scrolling responsive. Cap peak bandwidth
// so the foliage and the detailed atlas cannot monopolize the connection.
export const profiles=[
  [2160,20,16000,12000,'5.1'],
  [1080,19,6600,4900,'4.0'],
  [720,22,1850,1300,'3.1'],
  [540,24,1070,840,'3.1']
]

export const dimensions=(pass,short)=>pass==='wide'?[short*16/9,short]:[short,short*16/9]

export function encodeOptions(pass,short,folder,path,start=0){
  const [w,h]=dimensions(pass,short)
  const [,crf,rate,buffer,level]=profiles.find(row=>row[0]===short)
  const filter='scale='+w+':'+h+':flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,'+
    'setsar=1,format=yuv420p,unsharp=5:5:'+(short===2160?'.42':'.28')+':5:5:0'
  return ['-y','-filter_threads','3','-threads','3','-framerate','30','-start_number',String(start),'-i',folder+'/%05d.jpg',
    '-frames:v',String(720-start),'-an','-vf',filter,'-c:v','libx264','-threads','5','-preset',short<=720?'slow':'fast',
    '-profile:v','high','-level:v',level,'-crf',String(crf),'-maxrate',rate+'k','-bufsize',buffer+'k',
    // Protect the marker rings and shadow detail in the scroll tracks.
    ...(short<=720?['-x264-params','aq-mode=3:chroma-qp-offset=-5']:[]),
    '-g','6','-keyint_min','6','-sc_threshold','0','-bf','0','-refs','1','-pix_fmt','yuv420p',
    '-colorspace','bt709','-color_range','tv','-color_primaries','bt709','-color_trc','bt709',
    '-video_track_timescale','15360','-movflags','+faststart',path]
}
