import {useEffect, useState} from 'react';

export type EditorTab='Media'|'Subtitle'|'Text'|'Stock'|'Graphics'|'Layouts'|'Transitions'|'Effects'|'Audio'|'Progress'|'Presets'|'Tools'|'Skills'|'Systems'|'Fine'|'Pro'|'MotionPilot'|'CutMaster'|'StudioPro'|'Canvas'|'Thumbnail'|'Export'|'Sfx'|'GraphicsBrowser'|'ProPanels'|'AutoZoom'|'Silence'|'CaptionStyle'|'Stock2'|'Music2'|'Beat'|'Templates'|'SafeZone'|'Loudness'|'Speed'|'Filter'|'Shapes'|'Stickers'|'Frames'|'EndScreen'|'Chart'|'Countdown'|'LowerThird'|'Waveform'|'Shortcuts'|'TextAnim'|'Background'|'LogoWatermark'|'ProgressBar'|'ExportBurn';

type Item={tab:EditorTab;label:string;hint:string;path:string};
const sections:{title:string;items:Item[]}[]=[
 {title:'Create',items:[
  {tab:'Media',label:'Media',hint:'Upload video',path:'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Zm6 4v6l5-3-5-3Z'},
  {tab:'Subtitle',label:'Subtitle',hint:'Bottom caption',path:'M4 5h16v11H4zM7 19h4M7 12h7M7 9h10'},
  {tab:'Text',label:'Text',hint:'Titles and hero',path:'M5 6V4h14v2M12 4v16M9 20h6'},
  {tab:'Stock',label:'Stock',hint:'B-roll library',path:'M4 6h16v12H4zM4 15l5-5 4 4 3-3 4 4M8 9h.01'},
  {tab:'Graphics',label:'Graphics',hint:'Cards and pills',path:'M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z'}]},
 {title:'Edit',items:[
  {tab:'Layouts',label:'Layouts',hint:'Mobile, square, cards',path:'M4 4h7v16H4zM13 4h7v7h-7zM13 13h7v7h-7z'},
  {tab:'Transitions',label:'Transitions',hint:'Cuts and wipes',path:'M5 12h14M13 6l6 6-6 6M5 6v12'},
  {tab:'Effects',label:'Effects',hint:'Zoom and grade',path:'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z'},
  {tab:'Audio',label:'Audio',hint:'Music and SFX',path:'M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm10-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z'},
  {tab:'Progress',label:'Progress',hint:'Steps and counter',path:'M4 19V5M4 19h16M8 15v-4M12 15V8M16 15v-6'}]},
 {title:'More tools',items:[
  {tab:'Sfx',label:'SFX Library',hint:'Sound effects',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'GraphicsBrowser',label:'Graphics Browser',hint:'5,275 graphics',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'ProPanels',label:'Pro Panels',hint:'Keyframe, mask, colour',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'AutoZoom',label:'Auto Zoom',hint:'Punch-in cues',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Silence',label:'Silence Cut',hint:'Pause removal',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'CaptionStyle',label:'Caption Style',hint:'Subtitle looks',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Stock2',label:'Stock Library',hint:'34 stock clips',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Music2',label:'Music Library',hint:'13 tracks',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Beat',label:'Beat',hint:'Beat hold + pop',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Templates',label:'Templates',hint:'13 short templates',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'SafeZone',label:'Safe Zone',hint:'FB/YT/TikTok guides',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Loudness',label:'Loudness',hint:'LUFS normalize',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Speed',label:'Speed',hint:'Speed ramps',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Filter',label:'Filters',hint:'16 colour grades',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Shapes',label:'Shapes',hint:'35 shapes',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Stickers',label:'Stickers',hint:'48 stickers',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Frames',label:'Frames',hint:'16 frames',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'EndScreen',label:'End Screen',hint:'9 end screens',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Chart',label:'Chart',hint:'Data charts',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Countdown',label:'Countdown',hint:'16 countdowns',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'LowerThird',label:'Lower Third',hint:'12 lower thirds',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Waveform',label:'Waveform',hint:'Audio waveform',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Shortcuts',label:'Shortcuts',hint:'Keyboard map',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'TextAnim',label:'Text Animation',hint:'16 text animations',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'Background',label:'Background',hint:'Blur, gradient, image',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'LogoWatermark',label:'Logo Watermark',hint:'Corner logo',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'ProgressBar',label:'Progress Bar',hint:'Chapters + progress',path:'M4 4h16v16H4zM4 12h16'},
  {tab:'ExportBurn',label:'Export Burn',hint:'Burn overlays to MP4',path:'M4 4h16v16H4zM4 12h16'}]},
 {title:'Finish',items:[
  {tab:'Presets',label:'Presets',hint:'Motivational, teaching',path:'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5'},
  {tab:'Skills',label:'Skills',hint:'336 connected',path:'M12 3l2 5 5 .7-3.6 3.5.9 5.1L12 15l-4.3 2.3.9-5.1L5 8.7 10 8l2-5Z'},
  {tab:'Systems',label:'Systems',hint:'One-click',path:'M13 2 4 14h6l-1 8 9-12h-6l1-8Z'},
  {tab:'Fine',label:'Fine',hint:'Exact values',path:'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4'},
  {tab:'Pro',label:'Pro',hint:'CapCut / Premiere',path:'M6 3h12l3 6-9 12L3 9l3-6ZM3 9h18M12 21 8 9l2.5-6M12 21l4-12-2.5-6'},
  {tab:'MotionPilot',label:'MotionPilot',hint:'Recorder, 32 transitions',path:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 8.5l6 3.5-6 3.5v-7Z'},
  {tab:'CutMaster',label:'CutMaster',hint:'Video AI Edit MP4',path:'M4 5h16v14H4zM4 9h16M8 5v14M16 5v14'},
  {tab:'StudioPro',label:'Studio Pro',hint:'CapCut Premiere AE',path:'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5'},
  {tab:'Canvas',label:'Canvas',hint:'Drag, resize, layers',path:'M4 4h16v16H4zM4 12h16M12 4v16'},
  {tab:'Thumbnail',label:'Thumbnail',hint:'FB / YouTube',path:'M4 5h16v14H4zM8 15l3-3 2 2 3-4 4 5'},
  {tab:'Tools',label:'Tools',hint:'ATLAS systems',path:'M14.7 6.3a4 4 0 0 0-5.4 5L4 16.6V20h3.4l5.3-5.3a4 4 0 0 0 5-5.4l-2.6 2.6-2.1-.7-.7-2.1 2.4-2.8Z'},
  {tab:'Export',label:'Export',hint:'Download video',path:'M12 3v12M7 10l5 5 5-5M5 21h14'}]}];

function Icon({path,className='h-5 w-5'}:{path:string;className?:string}){
 return <svg aria-hidden="true" className={`${className} block shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={path}/></svg>;
}

function NavItem({item,active,onPick}:{item:Item;active:boolean;onPick:(t:EditorTab)=>void}){
 return <button type="button" title={item.label+" — "+item.hint} aria-label={item.label} onClick={()=>onPick(item.tab)} aria-current={active?'page':undefined}
  className={`atlas-nav-item relative flex min-h-10 w-full items-center gap-3 rounded-control px-3 py-2 text-left text-[13px] transition-colors duration-150 ${active
   ?'bg-surface-hover font-semibold text-accent-ink'
   :'font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'}`}>
  <Icon path={item.path}/>
  <span className="atlas-nav-label min-w-0 flex-1 truncate">{item.label}</span>
 </button>;
}

export const MERGED_TAB_TARGETS:Partial<Record<EditorTab,EditorTab>>={Stock2:'Stock',Music2:'Audio',Sfx:'Audio',GraphicsBrowser:'Graphics',Shapes:'Graphics',Stickers:'Graphics',Frames:'Graphics',ProgressBar:'Progress',CaptionStyle:'Subtitle',TextAnim:'Subtitle',Filter:'Effects',ProPanels:'StudioPro',Pro:'StudioPro',Templates:'Presets',Skills:'Tools',Systems:'Tools',Silence:'CutMaster',ExportBurn:'Export'};
export const canonicalTab=(tab:EditorTab):EditorTab=>MERGED_TAB_TARGETS[tab]??tab;
const MERGED_TABS=new Set(Object.keys(MERGED_TAB_TARGETS));
function NavSections({tab,onPick}:{tab:string;onPick:(t:EditorTab)=>void}){
 return <nav aria-label="Editor" className="atlas-nav-sections space-y-3 p-2">
  {sections.map(s=><div key={s.title}>
   <p className="atlas-nav-heading px-3 pb-1 text-[11px] font-medium text-ink-muted">{s.title}</p>
   <div className="space-y-1">{s.items.filter(it=>!MERGED_TABS.has(it.tab)).map(it=><NavItem key={it.tab} item={it} active={tab===it.tab} onPick={onPick}/>)}</div>
  </div>)}
 </nav>;
}

function Brand({onClose}:{onClose?:()=>void}){
 return <div className="flex items-center gap-3 border-b border-border-subtle px-3 py-3">
  <img src="/logo-icon.webp" width={256} height={256} decoding="async" alt="" className="h-8 w-8 shrink-0 rounded-control object-cover"/>
  <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink-primary">ATLAS Editor</p>
  {onClose&&<button type="button" autoFocus aria-label="Close menu" onClick={onClose}
   className="atlas-ghost atlas-icon shrink-0">
   <Icon path="M6 6l12 12M18 6L6 18"/></button>}
 </div>;
}

export default function Sidebar({open,onClose,tab,setTab,onCopyJson,onDownloadJson,onImportJson}:{open:boolean;onClose:()=>void;tab:string;setTab:(t:EditorTab)=>void;onCopyJson:()=>void;onDownloadJson:()=>void;onImportJson:(f:File)=>void}){
 const drawer=open;
 const [shown,setShown]=useState(false);

 useEffect(()=>{
  if(!drawer){setShown(false);return;}
  const raf=requestAnimationFrame(()=>setShown(true));
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};
  document.addEventListener('keydown',onKey);
  const prev=document.body.style.overflow;
  document.body.style.overflow='hidden';
  return ()=>{cancelAnimationFrame(raf);document.removeEventListener('keydown',onKey);document.body.style.overflow=prev;};
 },[drawer,onClose]);

 const pick=(x:EditorTab)=>{setTab(x);onClose();};
 const projectBtn='atlas-ghost flex min-h-10 items-center justify-center gap-2 text-xs border border-border-subtle';

 return drawer ? <div className="fixed inset-0 z-[400]" role="dialog" aria-modal="true" aria-label="Editor menu">
   <button type="button" aria-label="Close sidebar" onClick={onClose}
    className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-150 ${shown?'opacity-100':'opacity-0'}`}/>
   <aside id="atlas-sidebar-drawer" className={`sidebar-drawer absolute bottom-0 left-0 top-0 flex w-[280px] max-w-[85vw] flex-col overflow-hidden border-r border-border-subtle bg-panel shadow-modal transition-transform duration-150 ease-out ${shown?'translate-x-0':'-translate-x-full'}`}>
    <Brand onClose={onClose}/>
    <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
     <NavSections tab={tab} onPick={pick}/>
     <div className="sidebar-project border-t border-gray-100 p-3 dark:border-[#26282E]">
      <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-gray-400 dark:text-[#7c8698]">Project</p>
      <div className="grid grid-cols-2 gap-2">
       <button type="button" onClick={onCopyJson} className={projectBtn}>
        <Icon path="M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" className="h-4 w-4"/>Copy JSON</button>
       <button type="button" onClick={onDownloadJson} className={projectBtn}>
        <Icon path="M12 3v12M7 10l5 5 5-5M5 21h14" className="h-4 w-4"/>Download</button>
       <label className={`${projectBtn} col-span-2 cursor-pointer`}>
        <Icon path="M12 15V3M7 8l5-5 5 5M5 21h14" className="h-4 w-4"/>Import JSON
        <input type="file" accept="application/json,.json" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f)onImportJson(f);e.target.value='';}}/>
       </label>
      </div>
     </div>
    </div>
   </aside>
  </div> : null;
}
