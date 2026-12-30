import type {Clip} from '../types';
import type {KeepSegment} from '../auto/silence';
/** Non-destructive, source-relative cuts for one intact, unretimed asset. */
export function applySilenceCuts(clips:Clip[],mediaKey:string,segments:KeepSegment[],makeId:()=>string):Clip[]|null{
 const matches=clips.filter(c=>c.mediaKey===mediaKey);
 if(matches.length!==1||!segments.length)return null;
 const clip=matches[0];if((clip.sourceOffset??0)!==0||(clip.rate??1)!==1||clip.sourceDuration===undefined||Math.abs(clip.duration-clip.sourceDuration)>.05)return null;
 let end=0,output=clip.start;
 const next:Clip[]=[];
 for(const seg of segments){const a=seg.sourceStart,b=Math.min(clip.duration,seg.sourceEnd);
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<end-.001||a<0||b<=a)return null;
  next.push({...clip,id:next.length?makeId():clip.id,start:output,sourceOffset:a,duration:b-a,...(next.length?{transitionIn:undefined}:{})});output+=b-a;end=b;
 }
 if(output-clip.start>=clip.duration-.02)return null;
 return clips.flatMap(c=>c.id===clip.id?next:[c]);
}
