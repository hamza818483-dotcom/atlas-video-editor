import type {KeepSegment} from '../auto/silence';
import {useState} from 'react';
import StepFlow from '../cutmaster/StepFlow';import StylePicker from '../cutmaster/StylePicker';import UploadSample from '../cutmaster/UploadSample';import AiPrompt from '../cutmaster/AiPrompt';import SceneEditor from '../cutmaster/SceneEditor';import SceneTypes from '../cutmaster/SceneTypes';import AnimationVariants from '../cutmaster/AnimationVariants';import BanglaText from '../cutmaster/BanglaText';import PictureIcon from '../cutmaster/PictureIcon';import ColourBg from '../cutmaster/ColourBg';import SoundPanel from '../cutmaster/SoundPanel';import PausesPanel from '../cutmaster/PausesPanel';import DragResize from '../cutmaster/DragResize';import MyVideos from '../cutmaster/MyVideos';import RenderPanel from '../cutmaster/RenderPanel';import LangToggle from '../cutmaster/LangToggle';import SilenceCut from '../cutmaster/SilenceCut';import WordCaptions from '../cutmaster/WordCaptions';import FaceSafe from '../cutmaster/FaceSafe';import ChartTicket from '../cutmaster/ChartTicket';import RightWrong from '../cutmaster/RightWrong';import InspectorCM from '../cutmaster/InspectorCM';import CutMasterExact from '../cutmaster/CutMasterExact';import AutoEditPanel from '../auto/AutoEditPanel';
const secs=['Video','AI','Edit','MP4','Style','Scenes','Text','Sound','More'] as const;
export default function CutMasterPanel({onAdd,onVideo,onCues,onDuration,initialFile,onApplyCuts,onExport}:{onAdd:(t:string)=>void;onVideo:(u:string)=>void;onCues?:(c:any[])=>void;onDuration?:(d:number)=>void;initialFile?:File|null;onApplyCuts?:(segments:KeepSegment[],file:File)=>boolean;onExport?:()=>void}){
 const [sec,setSec]=useState<string>('Video');const [lang,setLang]=useState('bn');const [step,setStep]=useState(0);
 const go=(n:number)=>{setStep(n);setSec(secs[n])};
 return <div className="space-y-3">
  <AutoEditPanel onAdd={onAdd} onVideo={onVideo} onCues={onCues} onDuration={onDuration} initialFile={initialFile} onApplyCuts={onApplyCuts} onExport={onExport}/><StepFlow lang={lang} onStep={go}/>
  <LangToggle lang={lang} onLang={setLang}/><CutMasterExact onAdd={onAdd}/>
  <div className="flex flex-wrap gap-1">{secs.map(s=><button key={s} onClick={()=>setSec(s)} className={sec===s?'btn':'btn2'}>{s}</button>)}</div>
  {sec==='Video'&&<><UploadSample onVideo={onVideo} onAdd={onAdd}/><StylePicker onAdd={onAdd}/></>}
  {sec==='AI'&&<AiPrompt onAdd={onAdd}/>}
  {sec==='Edit'&&<><SceneEditor onAdd={onAdd}/><SceneTypes onAdd={onAdd}/><InspectorCM onAdd={onAdd}/><DragResize onAdd={onAdd}/></>}
  {sec==='MP4'&&<><RenderPanel onAdd={onAdd}/><MyVideos onAdd={onAdd}/></>}
  {sec==='Style'&&<><StylePicker onAdd={onAdd}/><ColourBg onAdd={onAdd}/><AnimationVariants onAdd={onAdd}/></>}
  {sec==='Scenes'&&<><SceneTypes onAdd={onAdd}/><ChartTicket onAdd={onAdd}/><RightWrong onAdd={onAdd}/></>}
  {sec==='Text'&&<><BanglaText onAdd={onAdd}/><WordCaptions onAdd={onAdd}/><FaceSafe onAdd={onAdd}/><PictureIcon onAdd={onAdd}/></>}
  {sec==='Sound'&&<><SoundPanel onAdd={onAdd}/><PausesPanel onAdd={onAdd}/><SilenceCut onAdd={onAdd}/></>}
  {sec==='More'&&<><MyVideos onAdd={onAdd}/><PictureIcon onAdd={onAdd}/><FaceSafe onAdd={onAdd}/></>}
  <p className="muted text-[11px]">Step {step+1}/4 · All styles free in ATLAS</p>
 </div>
}
