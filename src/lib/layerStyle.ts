import {normalizeCurves,normalizeLut,curvesActive,curveValue,sampleLut,type ColorCurves,type CubeLut} from './colorTools.ts';
/** Non-destructive frame-space layer processing shared by preview and export. */
export const BLEND_MODES=['source-over','multiply','screen','overlay','darken','lighten','difference','lighter'] as const;
export type LayerBlend=typeof BLEND_MODES[number];
export type Crop={left:number;right:number;top:number;bottom:number};
export type LayerMask={shape:'rect'|'ellipse';x:number;y:number;width:number;height:number;feather:number;expansion:number;invert:boolean};
export type Chroma={color:string;tolerance:number;softness:number;spill:number};
export type ColorGrade={exposure:number;contrast:number;highlights:number;shadows:number;whites:number;blacks:number;temperature:number;tint:number;saturation:number;vibrance:number};
export type LayerStyle={crop:Crop;mask?:LayerMask;chroma?:Chroma;blend:LayerBlend;grade:ColorGrade;curves:ColorCurves;lut?:CubeLut};
export const DEFAULT_CROP:Crop={left:0,right:0,top:0,bottom:0};
export const DEFAULT_MASK:LayerMask={shape:'rect',x:50,y:50,width:70,height:70,feather:0,expansion:0,invert:false};
export const DEFAULT_CHROMA:Chroma={color:'#00ff00',tolerance:32,softness:10,spill:75};
export const DEFAULT_GRADE:ColorGrade={exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,temperature:0,tint:0,saturation:0,vibrance:0};
const clamp=(v:number,min=0,max=1)=>Math.min(max,Math.max(min,v));
const value=(raw:unknown,min:number,max:number,fallback:number)=>typeof raw==='number'&&Number.isFinite(raw)?clamp(raw,min,max):fallback;
export function normalizeLayerStyle(input:unknown):LayerStyle{
 const r=(input&&typeof input==='object'?input:{}) as Partial<LayerStyle>;
 const crop=Object.fromEntries(Object.keys(DEFAULT_CROP).map(k=>[k,value(r.crop?.[k as keyof Crop],0,49,0)])) as Crop;
 const grade=Object.fromEntries(Object.keys(DEFAULT_GRADE).map(k=>[k,value(r.grade?.[k as keyof ColorGrade],k==='exposure'?-3:-100,k==='exposure'?3:100,0)])) as ColorGrade;
 const mask=r.mask&&['rect','ellipse'].includes(r.mask.shape)?{shape:r.mask.shape,x:value(r.mask.x,0,100,50),y:value(r.mask.y,0,100,50),width:value(r.mask.width,1,100,70),height:value(r.mask.height,1,100,70),feather:value(r.mask.feather,0,30,0),expansion:value(r.mask.expansion,-49,49,0),invert:r.mask.invert===true}:undefined;
 const chroma=r.chroma?{color:typeof r.chroma.color==='string'&&/^#[0-9a-f]{6}$/i.test(r.chroma.color)?r.chroma.color:DEFAULT_CHROMA.color,tolerance:value(r.chroma.tolerance,0,100,32),softness:value(r.chroma.softness,0,100,10),spill:value(r.chroma.spill,0,100,75)}:undefined;
 return {crop,mask,chroma,blend:BLEND_MODES.includes(r.blend as LayerBlend)?r.blend!:'source-over',grade,curves:normalizeCurves(r.curves),lut:normalizeLut(r.lut)};
}
export const hasLayerProcessing=(style:LayerStyle)=>!!style.mask||!!style.chroma||style.blend!=='source-over'||Object.values(style.crop).some(Boolean)||Object.values(style.grade).some(Boolean)||curvesActive(style.curves)||!!style.lut;
const smooth=(a:number,b:number,x:number)=>{if(a===b)return x>=b?1:0;const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export function maskAlpha(x:number,y:number,width:number,height:number,style:LayerStyle):number{
 const crop=style.crop;if(x<width*crop.left/100||x>=width*(1-crop.right/100)||y<height*crop.top/100||y>=height*(1-crop.bottom/100))return 0;
 const m=style.mask;if(!m)return 1;
 const min=Math.min(width,height),rx=Math.max(.5,width*m.width/200+m.expansion*min/100),ry=Math.max(.5,height*m.height/200+m.expansion*min/100);
 const dx=Math.abs(x-width*m.x/100),dy=Math.abs(y-height*m.y/100);
 let distance:number;
 if(m.shape==='ellipse')distance=(Math.hypot(dx/rx,dy/ry)-1)*Math.min(rx,ry);
 else{const a=dx-rx,b=dy-ry;distance=Math.hypot(Math.max(0,a),Math.max(0,b))+Math.min(0,Math.max(a,b))}
 const feather=m.feather*min/100;
 const alpha=feather>0?1-smooth(-feather/2,feather/2,distance):distance<=0?1:0;
 return m.invert?1-alpha:alpha;
}
const rgb=(hex:string)=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255] as const;
const luma=(r:number,g:number,b:number)=>.2126*r+.7152*g+.0722*b;
/** Deliberately bounded SDR grading; no implicit HDR or camera log conversion. */
export function processLayerPixels(data:Uint8ClampedArray,width:number,height:number,style:LayerStyle){
 const g=style.grade,graded=Object.values(g).some(Boolean),curve=curvesActive(style.curves),lut=style.lut,mask=!!style.mask||Object.values(style.crop).some(Boolean);
 const exposure=2**g.exposure,contrast=1+g.contrast/100,sat=1+g.saturation/100;
 const key=style.chroma,keyRgb=key?rgb(key.color):null;
 const keyChannel=keyRgb?keyRgb.indexOf(Math.max(...keyRgb)):-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;if(!data[i+3])continue;
  let r=data[i]/255,b=data[i+2]/255,green=data[i+1]/255,alpha=data[i+3]/255;
  if(mask)alpha*=maskAlpha(x+.5,y+.5,width,height,style);
  if(key&&keyRgb){
   const distance=Math.hypot(r-keyRgb[0],green-keyRgb[1],b-keyRgb[2])/Math.sqrt(3),threshold=key.tolerance/100,soft=key.softness/100;
   alpha*=soft?smooth(threshold,threshold+soft,distance):distance>threshold?1:0;
   if(alpha>0&&key.spill){const channels=[r,green,b];const others=channels.filter((_,j)=>j!==keyChannel),excess=Math.max(0,channels[keyChannel]-Math.max(...others));
    channels[keyChannel]-=excess*(key.spill/100)*(1-smooth(threshold+soft,Math.min(1,threshold+soft+.4),distance));[r,green,b]=channels}
  }
  if(alpha<=0){data[i+3]=0;continue}
  if(graded){
   r*=exposure;green*=exposure;b*=exposure;
   const l=clamp(luma(r,green,b)),shift=(g.shadows/100)*(1-l)**2*.45+(g.highlights/100)*l*l*.45+(g.blacks/100)*(1-l)**4*.3+(g.whites/100)*l**4*.3;
   r=(r-.5)*contrast+.5+shift+g.temperature/200;green=(green-.5)*contrast+.5+shift-g.tint/400;b=(b-.5)*contrast+.5+shift-g.temperature/200+g.tint/400;
   const lum=luma(r,green,b),chroma=Math.max(r,green,b)-Math.min(r,green,b),s=sat*(1+g.vibrance/100*(1-clamp(chroma)));
   r=lum+(r-lum)*s;green=lum+(green-lum)*s;b=lum+(b-lum)*s;
  }
  if(curve){const c=style.curves;r=curveValue(c.red,curveValue(c.master,r));green=curveValue(c.green,curveValue(c.master,green));b=curveValue(c.blue,curveValue(c.master,b));}
  if(lut)[r,green,b]=sampleLut(lut,r,green,b);
  data[i]=clamp(r)*255;data[i+1]=clamp(green)*255;data[i+2]=clamp(b)*255;data[i+3]=clamp(alpha)*255;
 }
}
