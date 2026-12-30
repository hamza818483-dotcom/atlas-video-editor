import {bounded} from './clipVisuals.ts';
export interface AudioMeasurement {peakDb:number;rmsDb:number;duration:number}
export function measureSamples(channels:readonly Float32Array[],sampleRate:number,start:number,end:number):AudioMeasurement{
 const lo=Math.max(0,Math.floor(start*sampleRate)),hi=Math.min(channels[0]?.length??0,Math.ceil(end*sampleRate));
 if(!Number.isFinite(sampleRate)||sampleRate<=0||hi<=lo||!channels.length)throw new Error('No audio in the selected source range');
 let peak=0,squares=0,count=0;
 for(const channel of channels)for(let i=lo;i<Math.min(hi,channel.length);i++){const v=channel[i];peak=Math.max(peak,Math.abs(v));squares+=v*v;count++}
 const db=(v:number)=>v>0?20*Math.log10(v):-Infinity;
 return {peakDb:db(peak),rmsDb:db(Math.sqrt(squares/count)),duration:(hi-lo)/sampleRate};
}
export function peakGain(measurement:AudioMeasurement,target=-1){
 if(!Number.isFinite(measurement.peakDb))throw new Error('Silent audio cannot be normalized');
 return bounded(target-measurement.peakDb,-48,24,0);
}
export async function measureSource(src:string,start:number,end:number,signal:AbortSignal){
 const response=await fetch(src,{signal});if(!response.ok)throw new Error('Cannot read source audio');
 const blob=await response.blob();if(blob.size>64*1024*1024)throw new Error('Source exceeds the 64 MB browser analysis limit');
 const context=new AudioContext();
 try{
  const buffer=await context.decodeAudioData(await blob.arrayBuffer());
  if(signal.aborted)throw new Error('Analysis cancelled');
  return measureSamples(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate,start,end);
 }finally{await context.close()}
}
