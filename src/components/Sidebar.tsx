import {useEffect, useRef, useState} from 'react';

export type EditorTab='Media'|'Subtitle'|'Text'|'Stock'|'Graphics'|'Layouts'|'Transitions'|'Effects'|'Audio'|'Progress'|'Presets'|'Tools'|'Skills'|'Systems'|'Fine'|'Pro'|'MotionPilot'|'CutMaster'|'Canvas'|'Thumbnail'|'Export';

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
 {title:'Finish',items:[
  {tab:'Presets',label:'Presets',hint:'Motivational, teaching',path:'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5'},
  {tab:'Skills',label:'Skills',hint:'336 connected',path:'M12 3l2 5 5 .7-3.6 3.5.9 5.1L12 15l-4.3 2.3.9-5.1L5 8.7 10 8l2-5Z'},
  {tab:'Systems',label:'Systems',hint:'One-click',path:'M13 2 4 14h6l-1 8 9-12h-6l1-8Z'},
  {tab:'Fine',label:'Fine',hint:'Exact values',path:'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4'},
  {tab:'Pro',label:'Pro',hint:'CapCut / Premiere',path:'M6 3h12l3 6-9 12L3 9l3-6ZM3 9h18M12 21 8 9l2.5-6M12 21l4-12-2.5-6'},
  {tab:'MotionPilot',label:'MotionPilot',hint:'Recorder, 32 transitions',path:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 8.5l6 3.5-6 3.5v-7Z'},
  {tab:'CutMaster',label:'CutMaster',hint:'Video AI Edit MP4',path:'M4 5h16v14H4zM4 9h16M8 5v14M16 5v14'},
  {tab:'Canvas',label:'Canvas',hint:'Drag, resize, layers',path:'M4 4h16v16H4zM4 12h16M12 4v16'},
  {tab:'Thumbnail',label:'Thumbnail',hint:'FB / YouTube',path:'M4 5h16v14H4zM8 15l3-3 2 2 3-4 4 5'},
  {tab:'Tools',label:'Tools',hint:'ATLAS systems',path:'M14.7 6.3a4 4 0 0 0-5.4 5L4 16.6V20h3.4l5.3-5.3a4 4 0 0 0 5-5.4l-2.6 2.6-2.1-.7-.7-2.1 2.4-2.8Z'},
  {tab:'Export',label:'Export',hint:'Download video',path:'M12 3v12M7 10l5 5 5-5M5 21h14'}]}];
const allItems=sections.flatMap(s=>s.items);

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

function NavSections({tab,onPick}:{tab:string;onPick:(t:EditorTab)=>void}){
 return <nav aria-label="Editor" className="atlas-nav-sections space-y-3 p-2">
  {sections.map(s=><div key={s.title}>
   <p className="atlas-nav-heading px-3 pb-1 text-[11px] font-medium text-ink-muted">{s.title}</p>
   <div className="space-y-1">{s.items.map(it=><NavItem key={it.tab} item={it} active={tab===it.tab} onPick={onPick}/>)}</div>
  </div>)}
 </nav>;
}

function Brand({onClose}:{onClose?:()=>void}){
 return <div className="flex items-center gap-3 border-b border-border-subtle px-3 py-3">
  <img src="/logo-icon.png" alt="" className="h-8 w-8 shrink-0 rounded-control object-cover"/>
  <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink-primary">ATLAS Editor</p>
  {onClose&&<button type="button" autoFocus aria-label="Close menu" onClick={onClose}
   className="atlas-ghost atlas-icon shrink-0">
   <Icon path="M6 6l12 12M18 6L6 18"/></button>}
 </div>;
}

export default function Sidebar({tab,setTab,onCopyJson,onDownloadJson,onImportJson}:{tab:string;setTab:(t:EditorTab)=>void;onCopyJson:()=>void;onDownloadJson:()=>void;onImportJson:(f:File)=>void}){
 const [drawer,setDrawer]=useState(false);
 const [shown,setShown]=useState(false);
 const bottomRef=useRef<HTMLDivElement>(null);

 useEffect(()=>{
  if(!drawer){setShown(false);return;}
  const raf=requestAnimationFrame(()=>setShown(true));
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setDrawer(false);};
  document.addEventListener('keydown',onKey);
  const prev=document.body.style.overflow;
  document.body.style.overflow='hidden';
  return ()=>{cancelAnimationFrame(raf);document.removeEventListener('keydown',onKey);document.body.style.overflow=prev;};
 },[drawer]);

 useEffect(()=>{
  const box=bottomRef.current;const el=box?.querySelector('[aria-current="page"]') as HTMLElement|null;
  if(!box||!el)return;
  const b=box.getBoundingClientRect(),r=el.getBoundingClientRect();
  if(r.left<b.left||r.right>b.right)el.scrollIntoView({behavior:'auto',block:'nearest',inline:'nearest'});
 },[tab]);

 const pick=(x:EditorTab)=>{setTab(x);setDrawer(false);};
 const projectBtn='atlas-project-btn atlas-ghost flex min-h-10 items-center justify-center gap-2 text-xs';
 const projectTools = (
   <div className="atlas-project-tools border-t border-border-subtle p-2">
    <p className="atlas-nav-heading px-1 pb-2 text-[11px] font-medium text-ink-muted">Project</p>
    <div className="atlas-project-grid grid gap-1">
     <button type="button" onClick={onCopyJson} aria-label="Copy project JSON" title="Copy project JSON" className={projectBtn}>
      <Icon path="M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" className="h-4 w-4"/><span className="atlas-nav-label">Copy JSON</span></button>
     <button type="button" onClick={onDownloadJson} aria-label="Download project JSON" title="Download project JSON" className={projectBtn}>
      <Icon path="M12 3v12M7 10l5 5 5-5M5 21h14" className="h-4 w-4"/><span className="atlas-nav-label">Download</span></button>
     <label title="Import project JSON" className={`${projectBtn} cursor-pointer`}>
      <Icon path="M12 15V3M7 8l5-5 5 5M5 21h14" className="h-4 w-4"/><span className="atlas-nav-label">Import JSON</span>
      <input type="file" accept="application/json,.json" aria-label="Import project JSON" className="sr-only" onChange={e=>{const f=e.target.files?.[0];if(f)onImportJson(f);e.target.value='';}}/>
     </label>
    </div>
   </div>
 );

 return <>
  <aside className="sidebar-desktop min-w-0 flex-col bg-panel" aria-label="Editor tools">
   <NavSections tab={tab} onPick={setTab}/>
   {projectTools}
  </aside>



  {drawer&&<div className="mobile-menu-dialog fixed inset-0 z-[400]" role="dialog" aria-modal="true" aria-label="Editor menu">
   <button type="button" aria-label="Close menu" onClick={()=>setDrawer(false)}
    className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${shown?'opacity-100':'opacity-0'}`}/>
   <aside className={`absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-panel shadow-modal transition-transform duration-200 ease-out ${shown?'translate-x-0':'-translate-x-full'}`}>
    <Brand onClose={()=>setDrawer(false)}/>
    <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
     <NavSections tab={tab} onPick={pick}/>
     {projectTools}
    </div>
   </aside>
  </div>}

  <nav aria-label="Editor" className="sidebar-mobile fixed inset-x-0 bottom-0 z-50 border-t border-border-subtle bg-panel pb-[env(safe-area-inset-bottom)]">
   <div className="flex min-h-[60px] items-stretch">
    <button type="button" aria-label="Open menu" aria-expanded={drawer} onClick={()=>setDrawer(true)} className="atlas-ghost shrink-0 self-center border-r border-border-subtle px-3">
     <Icon path="M4 7h16M4 12h16M4 17h16"/>
    </button>
   <div ref={bottomRef} className="flex min-w-0 flex-1 snap-x overflow-x-auto px-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {allItems.map(it=>{const active=tab===it.tab;return <button key={it.tab} type="button" title={it.hint} onClick={()=>setTab(it.tab)} aria-current={active?'page':undefined}
     className={`flex h-[60px] w-[68px] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-control px-1 py-1.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f05623]/60 ${active
      ?'font-semibold text-accent-ink'
      :'font-medium text-ink-secondary hover:text-ink-primary'}`}>
     <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active?'bg-surface-hover text-accent-ink':'text-ink-secondary'}`}>
      <Icon path={it.path}/></span>
     <span className="h-[14px] max-w-full truncate leading-[14px]">{it.label}</span>
    </button>;})}
   </div>
   </div>
  </nav>
 </>;
}
