import {useState} from 'react';
import TextBasedEditing from '../pro2/TextBasedEditing';
import SceneDetection from '../pro2/SceneDetection';
import AutoReframe from '../pro2/AutoReframe';
import LumetriScopes from '../pro2/LumetriScopes';
import ColorMatch from '../pro2/ColorMatch';
import EssentialSound from '../pro2/EssentialSound';
import AudioRemix from '../pro2/AudioRemix';
import ProxyWorkflow from '../pro2/ProxyWorkflow';
import MulticamSync from '../pro2/MulticamSync';
import Expressions from '../pro2/Expressions';
import GraphEditor from '../pro2/GraphEditor';
import ShapeLayers from '../pro2/ShapeLayers';
import PuppetPin from '../pro2/PuppetPin';
import TrackMatte from '../pro2/TrackMatte';
import Camera3D from '../pro2/Camera3D';
import Particles from '../pro2/Particles';
import PaintClone from '../pro2/PaintClone';
import RotoMask from '../pro2/RotoMask';
import Keylight from '../pro2/Keylight';
import WarpStabilize from '../pro2/WarpStabilize';
import RenderQueue from '../pro2/RenderQueue';
import CaptionTools from '../pro2/CaptionTools';
import VoiceTTS from '../pro2/VoiceTTS';
import OpticalFlow from '../pro2/OpticalFlow';
const tools=[
 ['Text Edit','Premiere',TextBasedEditing],['Scene Detect','Premiere',SceneDetection],['Auto Reframe','CapCut',AutoReframe],
 ['Scopes','Premiere',LumetriScopes],['Color Match','Premiere',ColorMatch],['Essential Sound','Premiere',EssentialSound],
 ['Audio Remix','Premiere',AudioRemix],['Proxy','Premiere',ProxyWorkflow],['Multicam','Premiere',MulticamSync],
 ['Expressions','After Effects',Expressions],['Graph Editor','After Effects',GraphEditor],['Shape Layers','After Effects',ShapeLayers],
 ['Puppet Pin','After Effects',PuppetPin],['Track Matte','After Effects',TrackMatte],['Camera 3D','After Effects',Camera3D],
 ['Particles','After Effects',Particles],['Paint / Clone','After Effects',PaintClone],['Roto Mask','After Effects',RotoMask],
 ['Keylight','After Effects',Keylight],['Stabilize','After Effects',WarpStabilize],['Render Queue','After Effects',RenderQueue],
 ['Caption Tools','CapCut',CaptionTools],['Voice / TTS','CapCut',VoiceTTS],['Optical Flow','CapCut',OpticalFlow],
] as const;
export default function StudioProPanel({onAdd}:{onAdd:(t:string)=>void}){
 const [q,setQ]=useState('');const [sel,setSel]=useState(0);
 const list=tools.map((t,i)=>({t,i})).filter(({t})=>(t[0]+t[1]).toLowerCase().includes(q.toLowerCase()));
 const Active=tools[sel][2] as any;
 return <section className="card p-3">
  <h2 className="text-sm font-bold">Studio Pro — CapCut / Premiere / After Effects</h2>
  <p className="muted mt-1 text-xs">24 gap module. Browser-possible real tools; AI BG remove, 3D tracker solve, generative fill server/GPU lagbe — fake claim nai.</p>
  <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search feature" className="field mt-3 w-full"/>
  <div className="mt-3 flex flex-wrap gap-1.5">{list.map(({t,i})=><button key={t[0]} type="button" onClick={()=>setSel(i)} className={`chip ${sel===i?'chip-on':''}`}>{t[0]}<span className="opacity-60"> · {t[1]}</span></button>)}</div>
  <div className="mt-4"><Active onAdd={onAdd}/></div>
 </section>;
}
