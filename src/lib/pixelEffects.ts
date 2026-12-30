import type {VisualEffect} from '../types';
export const needsPixelEffects=(effects?:VisualEffect[])=>!!effects?.some(e=>e.value>0&&['sharpen','grain','vignette'].includes(e.id));
const clamp=(n:number)=>Math.max(0,Math.min(255,n));
/** Stable seed from source time and normalized pixel location for shared rendering. */
function random(x:number,y:number,frame:number){
 let n=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(frame+1,1274126177);
 n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
export function processPixelEffects(pixels:Uint8ClampedArray,w:number,h:number,effects:VisualEffect[],sourceSeconds:number){
 const strength=(id:string)=>(effects.find(e=>e.id===id)?.value??0)/100;
 const sharpen=strength('sharpen'),grain=strength('grain'),vignette=strength('vignette');
 if(!sharpen&&!grain&&!vignette)return;
 const before=sharpen?pixels.slice():pixels,frame=Math.floor(sourceSeconds*30);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!pixels[i+3])continue;
  const rad=Math.min(1,Math.hypot((x+.5-w/2)/(w/2),(y+.5-h/2)/(h/2))/Math.SQRT2);
  const dark=1-vignette*Math.max(0,(rad-.2)/.8)**1.5*.85;
  const noise=grain?(random(Math.floor(x/w*540),Math.floor(y/h*960),frame)-.5)*grain*85:0;
  const left=x>0?i-4:i,right=x<w-1?i+4:i,up=y>0?i-w*4:i,down=y<h-1?i+w*4:i;
  for(let j=0;j<3;j++){
   const c=before[i+j],neighbor=(n:number)=>before[n+3]?before[n+j]:c;
   const detail=sharpen?sharpen*.6*(4*c-neighbor(left)-neighbor(right)-neighbor(up)-neighbor(down)):0;
   pixels[i+j]=clamp((c+detail)*dark+noise);
  }
 }
}
