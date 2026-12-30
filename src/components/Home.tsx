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

export default function Home({onOpen,onAllTools}:{onOpen:(t:EditorTab)=>void;onAllTools:()=>void}){
 return <main className="home-shell">
  <section className="home-hero">
   <div className="home-copy">
    <p className="home-eyebrow">ATLAS VIDEO EDITOR</p>
    <h2>সহজে রিল বানান</h2>
    <p className="home-sub">Make a reel in 4 easy steps. ভিডিও দিন, স্টাইল বেছে নিন, লেখা ঠিক করুন, ডাউনলোড করুন।</p>
    <div className="home-actions">
     <button type="button" className="home-primary" onClick={()=>onOpen('Media')}>শুরু করুন · Start</button>
     <button type="button" className="home-secondary" onClick={()=>onOpen('CutMaster')}>অটো এডিট · Auto edit</button>
    </div>
    <p className="home-note">সব ফিচার আছে — দরকারের সময় “সব টুল” থেকে নিন।</p>
   </div>
   <div className="home-phone" aria-hidden="true">
    <div className="home-phone-screen">
     <img src="/logo-icon.png" alt=""/>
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
