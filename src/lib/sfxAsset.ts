// Short original non-musical UI effects, encoded as local PCM WAV for the timeline.
export function createSfxFile(id:string):File{
 const rate=22050,duration=id==='whoosh'?.45:id==='pop'?.18:.08,n=Math.round(rate*duration),bytes=new ArrayBuffer(44+n*2),view=new DataView(bytes);
 const string=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i))};
 string(0,'RIFF');view.setUint32(4,36+n*2,true);string(8,'WAVE');string(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);string(36,'data');view.setUint32(40,n*2,true);
 let seed=17,low=0;
 for(let i=0;i<n;i++){const t=i/rate,u=t/duration;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/4294967296*2-1;low+=.1*(noise-low);
 const value=id==='whoosh'?(noise-low)*Math.sin(Math.PI*u)*.22:id==='pop'?Math.sin(2*Math.PI*(620*t-1200*t*t))*Math.sin(Math.PI*u)*Math.exp(-4*u)*.55:noise*Math.sin(Math.PI*u)*Math.exp(-7*u)*.35;
 view.setInt16(44+i*2,Math.round(value*32767),true)}
 return new File([bytes],id+'.wav',{type:'audio/wav'});
}
