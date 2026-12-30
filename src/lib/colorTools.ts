/** Standard .cube 3D lookup tables and editable five-point SDR curves. */
export type Curve=[number,number,number,number,number];
export type CurveChannel='master'|'red'|'green'|'blue';
export type ColorCurves=Record<CurveChannel,Curve>;
export type CubeLut={name:string;size:number;domainMin:[number,number,number];domainMax:[number,number,number];values:number[]};
const clamp=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v));
const identity:Curve=[0,.25,.5,.75,1];
export const DEFAULT_CURVES:ColorCurves={master:[...identity],red:[...identity],green:[...identity],blue:[...identity]};
export function normalizeCurves(raw:unknown):ColorCurves{
 const result={} as ColorCurves;
 for(const k of Object.keys(DEFAULT_CURVES) as CurveChannel[]){
  const points=(raw as Partial<ColorCurves>|undefined)?.[k];
  result[k]=Array.isArray(points)&&points.length===5?points.map((v,i)=>typeof v==='number'&&Number.isFinite(v)?clamp(v):identity[i]) as Curve:[...identity];
 }
 return result;
}
export const curvesActive=(curves:ColorCurves)=>Object.values(curves).some(points=>points.some((v,i)=>v!==identity[i]));
export function curveValue(points:Curve,input:number){
 const x=clamp(input)*4,i=Math.min(3,Math.floor(x)),f=x-i;
 return points[i]+(points[i+1]-points[i])*f;
}
const triplet=(v:unknown):v is [number,number,number]=>Array.isArray(v)&&v.length===3&&v.every(x=>typeof x==='number'&&Number.isFinite(x));
export function normalizeLut(raw:unknown):CubeLut|undefined{
 const r=raw as Partial<CubeLut>|undefined;
 if(!r||!Number.isInteger(r.size)||r.size!<2||r.size!>33||!triplet(r.domainMin)||!triplet(r.domainMax)||r.domainMin.some((x,i)=>x>=r.domainMax![i])||!Array.isArray(r.values)||r.values.length!==r.size!**3*3||r.values.some(x=>typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>4))return undefined;
 return {name:String(r.name??'Imported LUT').slice(0,120),size:r.size!,domainMin:[...r.domainMin],domainMax:[...r.domainMax],values:r.values.slice()};
}
export function parseCube(text:string,filename='Imported LUT'):CubeLut{
 if(text.length>4_000_000)throw new Error('LUT is too large (4 MB limit)');
 let name=filename,size=0,domainMin:[number,number,number]=[0,0,0],domainMax:[number,number,number]=[1,1,1];const values:number[]=[];
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const line=raw.trim();if(!line||line.startsWith('#'))continue;
  const parts=line.replace(/\s+#.*$/,'').trim().split(/\s+/),tag=parts[0];
  if(tag==='TITLE'){name=line.slice(5).trim().replace(/^"|"$/g,'')||filename;continue}
  if(tag==='LUT_3D_SIZE'){if(parts.length!==2||size)throw new Error('Invalid LUT_3D_SIZE');size=Number(parts[1]);if(!Number.isInteger(size)||size<2||size>33)throw new Error('Supported 3D LUT size is 2–33');continue}
  if(tag==='LUT_1D_SIZE')throw new Error('Only 3D .cube LUTs are supported');
  if(tag==='DOMAIN_MIN'||tag==='DOMAIN_MAX'){const v=parts.slice(1).map(Number);if(!triplet(v))throw new Error('Invalid LUT domain');if(tag==='DOMAIN_MIN')domainMin=v;else domainMax=v;continue}
  const v=parts.map(Number);if(!triplet(v)||!size)throw new Error('Invalid LUT data row');
  values.push(...v);if(values.length>size**3*3)throw new Error('Too many LUT rows');
 }
 const lut=normalizeLut({name,size,domainMin,domainMax,values});if(!lut)throw new Error('Incomplete or invalid 3D LUT');return lut;
}
/** Adobe .cube convention: red changes fastest, then green, then blue. */
export function sampleLut(lut:CubeLut,r:number,g:number,b:number):[number,number,number]{
 const size=lut.size,last=size-1,d=lut.values,lo=lut.domainMin,hi=lut.domainMax;
 const x=clamp((r-lo[0])/(hi[0]-lo[0]))*last,y=clamp((g-lo[1])/(hi[1]-lo[1]))*last,z=clamp((b-lo[2])/(hi[2]-lo[2]))*last;
 const x0=Math.min(last-1,Math.floor(x)),y0=Math.min(last-1,Math.floor(y)),z0=Math.min(last-1,Math.floor(z)),fx=x-x0,fy=y-y0,fz=z-z0;
 const i=((z0*size+y0)*size+x0)*3,dy=size*3,dz=size*size*3;
 const lerp=(a:number,b:number,f:number)=>a+(b-a)*f;
 const channel=(c:number)=>{const j=i+c;return lerp(lerp(lerp(d[j],d[j+3],fx),lerp(d[j+dy],d[j+dy+3],fx),fy),lerp(lerp(d[j+dz],d[j+dz+3],fx),lerp(d[j+dz+dy],d[j+dz+dy+3],fx),fy),fz)};
 return [channel(0),channel(1),channel(2)];
}
