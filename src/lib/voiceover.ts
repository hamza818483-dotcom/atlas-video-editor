/** Convert locally recorded microphone data into a seekable, finite PCM file.
 * Mono is intentional for dialogue and keeps browser storage small. */
export function monoWav(channels:readonly Float32Array[],sampleRate:number):ArrayBuffer{
 const length=channels[0]?.length??0;if(!length||sampleRate<=0||channels.some(c=>c.length!==length))throw new Error('Empty microphone recording');
 const bytes=new ArrayBuffer(44+length*2),v=new DataView(bytes);
 const str=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)v.setUint8(offset+i,value.charCodeAt(i))};
 str(0,'RIFF');v.setUint32(4,36+length*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,length*2,true);
 for(let i=0;i<length;i++){const value=Math.max(-1,Math.min(1,channels.reduce((sum,c)=>sum+c[i],0)/channels.length));v.setInt16(44+i*2,Math.round(value*(value<0?32768:32767)),true)}
 return bytes;
}
export async function recordingToWav(blob:Blob){
 const context=new AudioContext();
 try{const buffer=await context.decodeAudioData(await blob.arrayBuffer());
  const bytes=monoWav(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate);
  return new File([bytes],'Voiceover '+new Date().toISOString().replace(/[:.]/g,'-')+'.wav',{type:'audio/wav'});
 }finally{await context.close()}
}
