import type {Clip} from '../types';
import {normalizeTextStyle,textMotionProgress,graphemes,motionPose,clamp01} from './textMotion';
/** One deterministic canvas renderer, independent of CSS animations and wall-clock time. */
export function drawTextLines(ctx:CanvasRenderingContext2D,c:Clip,time:number,x:number,y:number,px:number,maxWidth:number,scale:number,lines:string[]){
 const style=normalizeTextStyle(c.textStyle),progress=textMotionProgress(c,time),id=c.textMotion?.id,pose=motionPose(id,progress);
 ctx.font=`${style.weight} ${px}px "${c.textFont??'Hind Siliguri'}", Inter, sans-serif`;
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#000';ctx.shadowBlur=(c.textShadow??8)*scale;
 if('letterSpacing' in ctx)(ctx as CanvasRenderingContext2D&{letterSpacing:string}).letterSpacing=`${style.tracking*px}px`;
 const width=Math.min(maxWidth,Math.max(px,...lines.map(line=>ctx.measureText(line).width))),leading=px*style.leading;
 const color=c.textColor||'#fff';
 const paint=(value:string,xx:number,yy:number,max:number)=>{
  if(style.strokeWidth){ctx.lineWidth=style.strokeWidth*px*2;ctx.lineJoin='round';ctx.strokeStyle=style.strokeColor;ctx.strokeText(value,xx,yy,max)}
  ctx.fillText(value,xx,yy,max);
 };
 ctx.save();ctx.translate(x+pose.x*px,y+pose.y*px);ctx.rotate(pose.rotation);ctx.scale(pose.sx,pose.sy);ctx.translate(-x,-y);ctx.globalAlpha*=pose.opacity;
 if(pose.blur>0)ctx.filter=`blur(${pose.blur*px}px)`;
 if(id==='glow-pulse'){const glow=.5+.5*Math.sin(progress*Math.PI*2);ctx.shadowColor='#a78bfa';ctx.shadowBlur=px*(.12+.3*glow)}
 lines.forEach((line,index)=>{
  const yy=y-(lines.length-1-index)*leading,actual=ctx.measureText(line).width,shrink=Math.min(1,maxWidth/Math.max(1,actual));
  const lineWidth=actual*shrink;
  ctx.save();
  if(style.backgroundOpacity){ctx.save();ctx.shadowBlur=0;ctx.globalAlpha*=style.backgroundOpacity;ctx.fillStyle=style.background;ctx.fillRect(x-lineWidth/2-px*.16,yy-px*.57,lineWidth+px*.32,px*1.14);ctx.restore()}
  const setFill=()=>{
   if(id==='gradient-sweep'){const u=(Math.sin(progress*Math.PI*2)+1)/2,g=ctx.createLinearGradient(x-lineWidth/2,0,x+Math.max(1,lineWidth/2),0);g.addColorStop(0,'#a78bfa');g.addColorStop(.1+.8*u,color);g.addColorStop(1,c.textGradient??'#ff8a50');ctx.fillStyle=g}
   else if(c.textGradient){const g=ctx.createLinearGradient(x-lineWidth/2,0,x+Math.max(1,lineWidth/2),0);g.addColorStop(0,color);g.addColorStop(1,c.textGradient);ctx.fillStyle=g}
   else ctx.fillStyle=color;
  };
  setFill();
  const runs=id==='word-stagger'||id==='karaoke-highlight'?line.match(/\S+|\s+/gu)??[]:graphemes(line);
  if(id==='typewriter'){
   const count=Math.floor(clamp01(progress)*runs.length);
   if(count){const prefix=runs.slice(0,count).join(''),prefixWidth=ctx.measureText(prefix).width*shrink;paint(prefix,x-lineWidth/2+prefixWidth/2,yy,Math.max(1,prefixWidth))}
  }else if(id==='letter-stagger'||id==='word-stagger'||id==='wave'||id==='karaoke-highlight'){
   let prefix='',nonSpace=0;const visible=runs.filter(v=>v.trim()).length;const active=Math.min(visible-1,Math.floor((progress%1)*visible));
   for(const run of runs){
    const left=ctx.measureText(prefix).width*shrink+x-lineWidth/2,runWidth=ctx.measureText(run).width*shrink;prefix+=run;if(!run.trim())continue;
    const u=clamp01(progress*(visible+1)-nonSpace),offset=id==='wave'?Math.sin(progress*Math.PI*2-nonSpace*.65)*px*.15:((id==='word-stagger'||id==='letter-stagger')?(1-u)*px*.35:0);
    ctx.save();ctx.globalAlpha*=id==='word-stagger'||id==='letter-stagger'?u:1;
    if(id==='karaoke-highlight'&&nonSpace===active){ctx.save();ctx.shadowBlur=0;ctx.fillStyle='#6d28d9';ctx.fillRect(left-px*.03,yy-px*.53,runWidth+px*.06,px*1.06);ctx.restore();ctx.fillStyle='#fff'}
    paint(run,left+runWidth/2,yy+offset,Math.max(1,runWidth));ctx.restore();nonSpace++;
   }
  }else paint(line,x,yy,maxWidth);
  if(id==='underline-draw'){ctx.save();ctx.shadowBlur=0;ctx.fillStyle='#ff8a50';ctx.fillRect(x-lineWidth/2,yy+px*.56,lineWidth*clamp01(progress),Math.max(1,px*.045));ctx.restore()}
  ctx.restore();
 });
 ctx.restore();
 return {width,leading};
}
