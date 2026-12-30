import {useEffect,useRef,useState} from 'react';
type Scope='histogram'|'waveform'|'vectorscope';
const W=240,H=112;
export function ColorScopes(){
 const [open,setOpen]=useState(false),[mode,setMode]=useState<Scope>('histogram'),[status,setStatus]=useState('Open the composition preview to monitor colour.');
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!open)return;
  const sample=document.createElement('canvas');sample.width=108;sample.height=192;
  const read=sample.getContext('2d',{willReadFrequently:true});if(!read)return;
  const draw=()=>{
   const output=canvas.current?.getContext('2d'),source=document.querySelector<HTMLCanvasElement>('canvas[aria-label="Timeline composition"]');
   if(!output)return;output.fillStyle='#101116';output.fillRect(0,0,W,H);
   if(!source){setStatus('No edited composition canvas.');return}
   try{
    read.drawImage(source,0,0,sample.width,sample.height);const p=read.getImageData(0,0,sample.width,sample.height).data;
    output.strokeStyle='#343742';output.lineWidth=1;
    for(let i=0;i<=4;i++){output.beginPath();output.moveTo(0,i*(H-1)/4);output.lineTo(W,i*(H-1)/4);output.stroke()}
    let luma=0,clipped=0;const bins=[new Uint32Array(128),new Uint32Array(128),new Uint32Array(128)];
    if(mode==='vectorscope'){output.beginPath();output.ellipse(W/2,H/2,H/2-4,H/2-4,0,0,Math.PI*2);output.stroke();output.beginPath();output.moveTo(W/2,0);output.lineTo(W/2,H);output.moveTo(W/2-H/2,H/2);output.lineTo(W/2+H/2,H/2);output.stroke()}
    for(let i=0;i<p.length;i+=4){
     const r=p[i]/255,g=p[i+1]/255,b=p[i+2]/255,y=.2126*r+.7152*g+.0722*b;luma+=y;if(y<.01||y>.99)clipped++;
     if(mode==='histogram'){bins[0][Math.floor(r*127)]++;bins[1][Math.floor(g*127)]++;bins[2][Math.floor(b*127)]++;}
     if(mode==='waveform'){const x=((i/4)%sample.width)/(sample.width-1)*W;output.fillStyle='rgba(151,230,190,.15)';output.fillRect(x,(1-y)*(H-1),2,1);}
     if(mode==='vectorscope'){const cb=(b-y)/1.8556,cr=(r-y)/1.5748;output.fillStyle=`rgba(${Math.round(r*255)},${Math.round(g*255)},${Math.round(b*255)},.25)`;output.fillRect(W/2+cb*(H-8),H/2-cr*(H-8),2,2);}
    }
    if(mode==='histogram'){
     const peak=Math.max(1,...bins.flatMap(a=>Array.from(a)));const colors=['#ff5e64','#54dd8c','#649eff'];
     bins.forEach((bin,c)=>{output.beginPath();output.strokeStyle=colors[c];for(let i=0;i<128;i++){const x=i*W/127,y=H-2-bin[i]/peak*(H-9);if(i===0)output.moveTo(x,y);else output.lineTo(x,y)}output.stroke()});
    }
    setStatus(`Mean luma ${Math.round(luma/(p.length/4)*100)}% · Near-black/white ${Math.round(clipped/(p.length/4)*100)}%`);
   }catch{setStatus('Scope could not read preview pixels.')}
  };
  draw();const timer=window.setInterval(draw,350);return()=>clearInterval(timer);
 },[open,mode]);
 return <details className="space-y-2 border-t border-border-subtle pt-3" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary className="cursor-pointer text-xs font-semibold">Colour scopes</summary>
  <label className="block text-xs">Edited preview signal<select aria-label="Colour scope type" className="field mt-1" value={mode} onChange={e=>setMode(e.target.value as Scope)}><option value="histogram">RGB histogram</option><option value="waveform">Luma waveform</option><option value="vectorscope">Vectorscope (Cb/Cr)</option></select></label>
  <canvas ref={canvas} width={W} height={H} aria-label={mode+' display'} className="w-full rounded border border-border-subtle"/>
  <p className="text-[10px] muted" role="status">{status}</p>
 </details>
}
