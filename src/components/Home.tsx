import {useRef,useState} from 'react';
import type {ChangeEvent,DragEvent} from 'react';
import type {EditorTab} from './Sidebar';

const steps:{n:string;bn:string;en:string;desc:string;tab:EditorTab;icon:string}[]=[
 {n:'1',bn:'ভিডিও যোগ করুন',en:'Add video',desc:'ফোন বা কম্পিউটার থেকে ভিডিও নিন',tab:'Media',icon:'M12 16V4m0 0 4 4m-4-4L8 8M4 20h16'},
 {n:'2',bn:'স্টাইল বেছে নিন',en:'Choose style',desc:'ATLAS-এর তৈরি স্টাইল এক ক্লিকে',tab:'Presets',icon:'M12 3l9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5'},
 {n:'3',bn:'লেখা ঠিক করুন',en:'Fix subtitle',desc:'সাবটাইটেল নিচে, মুখের উপর নয়',tab:'Subtitle',icon:'M4 5h16v11H4zM7 19h4M7 12h7M7 9h10'},
 {n:'4',bn:'ডাউনলোড করুন',en:'Download',desc:'তৈরি ভিডিও সেভ করুন',tab:'Export',icon:'M12 3v12m0 0 5-5m-5 5-5-5M5 21h14'},
];
const groups:{bn:string;en:string;items:{bn:string;en:string;tab:EditorTab}[]}[]=[
 {bn:'তৈরি করুন',en:'Create',items:[{bn:'ভিডিও',en:'Media',tab:'Media'},{bn:'সাবটাইটেল',en:'Subtitle',tab:'Subtitle'},{bn:'লেখা',en:'Text',tab:'Text'},{bn:'স্টক ভিডিও',en:'Stock',tab:'Stock'}]},
 {bn:'এডিট করুন',en:'Edit',items:[{bn:'অটো এডিট',en:'CutMaster',tab:'CutMaster'},{bn:'সাউন্ড',en:'Audio',tab:'Audio'},{bn:'ট্রানজিশন',en:'Transitions',tab:'Transitions'},{bn:'ইফেক্ট',en:'Effects',tab:'Effects'}]},
 {bn:'শেষ করুন',en:'Finish',items:[{bn:'থাম্বনেইল',en:'Thumbnail',tab:'Thumbnail'},{bn:'ডাউনলোড',en:'Export',tab:'Export'},{bn:'সব টুল',en:'All tools',tab:'Tools'},{bn:'প্রো টুল',en:'Studio Pro',tab:'StudioPro'}]},
];
function Icon({d}:{d:string}){return <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>}

export default function Home({onOpen,onAllTools,onVideo,onSample}:{onOpen:(t:EditorTab)=>void;onAllTools:()=>void;onVideo:(url:string,name:string,file?:File)=>void;onSample:()=>void}){
 const inputRef=useRef<HTMLInputElement>(null);
 const [dragging,setDragging]=useState(false);
 const [error,setError]=useState('');
 const pick=(file?:File|null)=>{
  if(!file)return;
  if(!file.type.startsWith('video/')){setError('শুধু ভিডিও ফাইল দিন · Please choose a video file');return}
  setError('');
  onVideo(URL.createObjectURL(file),file.name,file);
 };
 const onChange=(e:ChangeEvent<HTMLInputElement>)=>{pick(e.target.files?.[0]);e.target.value=''};
 const onDrop=(e:DragEvent<HTMLDivElement>)=>{e.preventDefault();setDragging(false);pick(e.dataTransfer.files?.[0])};
 return <main className="home-shell">
  <section className="home-hero">
   <div className="home-copy">
    <p className="home-eyebrow">ATLAS VIDEO EDITOR</p>
    <h2>সহজে রিল বানান</h2>
    <p className="home-sub">Make a reel in 4 easy steps. ভিডিও দিন, স্টাইল বেছে নিন, লেখা ঠিক করুন, ডাউনলোড করুন।</p>
    <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={onChange} aria-label="Gallery theke video choose korun"/>
    <div className={'home-upload'+(dragging?' home-upload-drag':'')} role="button" tabIndex={0}
     aria-label="Video upload ba gallery theke choose korun"
     onClick={()=>inputRef.current?.click()}
     onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inputRef.current?.click()}}}
     onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={onDrop}>
     <span className="home-upload-icon"><Icon d="M12 16V4m0 0 4 4m-4-4L8 8M4 20h16"/></span>
     <strong>ভিডিও আপলোড করুন</strong>
     <span>Gallery থেকে choose করুন · Upload / choose from gallery</span>
     <small>Tap করুন বা ভিডিও এখানে drag করে ছাড়ুন — MP4, MOV, WebM</small>
    </div>
    {error&&<p className="home-upload-error" role="alert">{error}</p>}
    <div className="home-actions">
     <button type="button" className="home-secondary" onClick={onSample}>স্যাম্পল দিয়ে ট্রাই করুন · Try sample</button>
     <button type="button" className="home-secondary" onClick={()=>onOpen('CutMaster')}>অটো এডিট · Auto edit</button>
    </div>
    <p className="home-note">ভিডিও দিলেই কথা শুনে subtitle বসে অটো এডিট শুরু হবে।</p>
   </div>
   <div className="home-phone" aria-hidden="true">
    <div className="home-phone-screen">
     <img src="/logo-icon.webp" width={256} height={256} decoding="async" alt=""/>
     <div className="home-phone-face"/>
     <div className="home-phone-sub"><span>কেমিস্ট্রিতে দক্ষতা চাই</span><strong>কেমিস্ট্রি ২০+</strong></div>
    </div>
   </div>
  </section>

  <section aria-label="4 steps" className="home-steps">
   {steps.map(s=><button key={s.n} type="button" className="home-step" onClick={()=>onOpen(s.tab)}>
    <span className="home-step-top"><span className="home-step-num">{s.n}</span><Icon d={s.icon}/></span>
    <strong>{s.bn}</strong><span className="home-step-en">{s.en}</span><small>{s.desc}</small>
   </button>)}
  </section>

  <section className="home-groups" aria-label="Tools">
   {groups.map(g=><div key={g.en} className="home-group">
    <h3>{g.bn} <span>{g.en}</span></h3>
    <div className="home-tiles">
     {g.items.map(it=><button key={it.tab+it.en} type="button" className="home-tile" onClick={()=>it.en==='All tools'?onAllTools():onOpen(it.tab)}>
      <strong>{it.bn}</strong><span>{it.en}</span></button>)}
    </div>
   </div>)}
  </section>
 </main>;
}
