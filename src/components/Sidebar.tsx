import {useState} from 'react';

export type EditorTab='Media'|'Subtitle'|'Text'|'Stock'|'Graphics'|'Layouts'|'Transitions'|'Effects'|'Audio'|'Progress'|'Presets'|'Tools'|'Skills'|'Systems'|'Fine'|'Pro'|'MotionPilot'|'Canvas'|'Thumbnail'|'Export';
const sections:{title:string;items:{tab:EditorTab;label:string;hint:string;path:string}[]}[]=[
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
  {tab:'Presets',label:'Presets',hint:'Motivational, teaching',path:'M5 7h14M5 12h14M5 17h14M8 5v4M16 10v4M11 15v4'},
  {tab:'Skills',label:'Skills',hint:'336 connected',path:'M12 3l2 5 5 .7-3.6 3.5.9 5.1L12 15l-4.3 2.3.9-5.1L5 8.7 10 8l2-5Z'},
  {tab:'Systems',label:'Systems',hint:'One-click',path:'M5 12h14M12 5v14M5 5l14 14M19 5L5 19'},
  {tab:'Fine',label:'Fine',hint:'Exact values',path:'M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4'},
  {tab:'Pro',label:'Pro',hint:'CapCut / Premiere',path:'M12 3v18M3 12h18M6 6l12 12M18 6L6 18'},
  {tab:'MotionPilot',label:'MotionPilot',hint:'Recorder, 32 transitions',path:'M12 3v18M3 12h18'},
  {tab:'Canvas',label:'Canvas',hint:'Drag, resize, layers',path:'M4 4h16v16H4zM4 12h16M12 4v16'},
  {tab:'Thumbnail',label:'Thumbnail',hint:'FB / YouTube',path:'M4 5h16v14H4zM8 15l3-3 2 2 3-4 4 5'},
  {tab:'Tools',label:'Tools',hint:'ATLAS systems',path:'M14.7 6.3a4 4 0 0 0-5.4 5L4 16.6V20h3.4l5.3-5.3a4 4 0 0 0 5-5.4l-2.6 2.6-2.1-.7-.7-2.1 2.4-2.8Z'},
  {tab:'Export',label:'Export',hint:'Download video',path:'M12 3v12M7 10l5 5 5-5M5 21h14'}]}];
function Icon({path}:{path:string}){return <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={path}/></svg>}
export default function Sidebar({tab,setTab,onCopyJson,onDownloadJson,onImportJson}:{tab:string;setTab:(t:EditorTab)=>void;onCopyJson:()=>void;onDownloadJson:()=>void;onImportJson:(f:File)=>void}){
 const [drawer,setDrawer]=useState(false);const pick=(x:EditorTab)=>{setTab(x);setDrawer(false)};
 return <><aside className="sidebar-desktop hidden overflow-hidden lg:block rounded-2xl border border-gray-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,.06)] lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto">
  <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-4">
   <img src="/logo-icon.png" alt="ATLAS Video Editor" className="h-11 w-11 shrink-0 rounded-full border border-gray-100 object-cover"/>
   <div className="min-w-0"><p className="truncate text-[15px] font-bold text-gray-900">ATLAS Editor</p><p className="truncate text-xs text-gray-500">Video settings</p></div>
   <span className="ml-auto rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">Muse API</span>
  </div>
  <nav aria-label="Editor" className="flex gap-1 overflow-x-auto p-2 lg:block lg:space-y-4 lg:overflow-visible">
   {sections.map(s=><div key={s.title} className="shrink-0 lg:shrink">
    <p className="hidden px-3 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-gray-400 lg:block">{s.title}</p>
    <div className="flex gap-1 lg:block lg:space-y-0.5">{s.items.map(it=>{
     const active=tab===it.tab;
     return <button key={it.tab} type="button" onClick={()=>setTab(it.tab)} aria-current={active?'page':undefined}
      className={`flex w-auto items-center gap-3 whitespace-nowrap rounded-[10px] px-3 py-2.5 text-left text-sm transition-colors lg:w-full ${active?'bg-[#E7F3FF] font-bold text-[#1877F2]':'font-medium text-gray-800 hover:bg-gray-100'}`}>
      <span className={active?'text-[#1877F2]':'text-gray-500'}><Icon path={it.path}/></span>
      <span className="min-w-0"><span className="block leading-tight">{it.label}</span><span className={`hidden truncate text-[11px] font-normal lg:block ${active?'text-[#1877F2]/80':'text-gray-400'}`}>{it.hint}</span></span>
      {active&&<span className="ml-auto hidden h-2 w-2 rounded-full bg-[#1877F2] lg:block"/>}
     </button>})}
    </div></div>)}
  </nav>
  <div className="hidden border-t border-gray-100 p-3 lg:block">
   <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">Project JSON / Muse</p>
   <div className="mt-2 grid grid-cols-2 gap-2">
    <button type="button" onClick={onCopyJson} className="rounded-[10px] border border-gray-200 bg-white px-2 py-2 text-xs font-semibold hover:bg-gray-50">Copy JSON</button>
    <button type="button" onClick={onDownloadJson} className="rounded-[10px] border border-gray-200 bg-white px-2 py-2 text-xs font-semibold hover:bg-gray-50">Download</button>
    <label className="col-span-2 cursor-pointer rounded-[10px] bg-gray-100 px-2 py-2 text-center text-xs font-semibold hover:bg-gray-200">Import project JSON
     <input type="file" accept="application/json,.json" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f)onImportJson(f);e.target.value=''}}/>
    </label>
   </div>
   <p className="mt-2 px-1 text-[11px] leading-relaxed text-gray-400">window.ATLAS_EDITOR + MCP server ready. Docs: API.md</p>
  </div>
 </aside>

  <button type="button" aria-label="Open menu" onClick={()=>setDrawer(true)} className="fixed left-3 top-[72px] z-50 flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white shadow lg:hidden">
   <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  {drawer&&<div className="fixed inset-0 z-[60] lg:hidden">
   <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={()=>setDrawer(false)}/>
   <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] overflow-y-auto bg-white shadow-xl">
    <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-4">
     <img src="/logo-icon.png" alt="ATLAS" className="h-10 w-10 rounded-full object-cover"/>
     <p className="font-bold text-gray-900">ATLAS Editor</p>
     <button aria-label="Close" onClick={()=>setDrawer(false)} className="ml-auto flex h-9 w-9 items-center justify-center rounded-full hover:bg-gray-100">
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <nav className="space-y-4 p-2">{sections.map(s=><div key={s.title}>
     <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">{s.title}</p>
     {s.items.map(it=>{const active=tab===it.tab;return <button key={it.tab} type="button" onClick={()=>pick(it.tab)}
      className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm ${active?'bg-[#E7F3FF] font-bold text-[#1877F2]':'font-medium text-gray-800 hover:bg-gray-100'}`}>
      <span className={active?'text-[#1877F2]':'text-gray-500'}><Icon path={it.path}/></span>
      <span><span className="block leading-tight">{it.label}</span><span className="block text-[11px] font-normal text-gray-400">{it.hint}</span></span>
      </button>})}</div>)}</nav>
   </aside></div>}
  <nav aria-label="Editor mobile" className="sidebar-mobile fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(0,0,0,.08)] backdrop-blur lg:hidden">
   <div className="flex overflow-x-auto px-1 [-webkit-overflow-scrolling:touch]">
   {sections.flatMap(x=>x.items).map(it=>{const active=tab===it.tab;return <button key={it.tab} type="button" onClick={()=>setTab(it.tab)} aria-current={active?'page':undefined}
     className={`flex min-h-[60px] min-w-[68px] flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] ${active?'font-bold text-[#1877F2]':'font-medium text-gray-600'}`}>
     <Icon path={it.path}/><span className="max-w-full truncate">{it.label}</span>
     <span className={`h-1 w-6 rounded-full ${active?'bg-[#1877F2]':'bg-transparent'}`}/></button>})}
   </div></nav></>
}
