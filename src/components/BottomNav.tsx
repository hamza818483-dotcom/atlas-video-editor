import {useEffect,useState} from 'react';
import {canonicalTab,type EditorTab} from './Sidebar';

/* Ekta-i navigation: niche 5 nav (Home Video Text Style Download).
   Prottek nav tap korle upore sheet khule — oi nav-er sob option Bangla-te,
   boro button-e. Option tap korlei sei panel khule, sheet bondho hoy.
   Sob 22 tab ekhanei ache, onno kothao khujte hobe na. */

type Opt={tab?:EditorTab;action?:string;bn:string;hint:string};
type Group={id:string;bn:string;en:string;path:string;opts:Opt[]};

export const NAV_GROUPS:Group[]=[
 {id:'home',bn:'হোম',en:'Home',path:'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9Z',opts:[
  {action:'home',bn:'হোম পেজ',hint:'শুরু থেকে ভিডিও নিন'},
  {tab:'Media',bn:'ভিডিও আপলোড',hint:'গ্যালারি থেকে ভিডিও যোগ করুন'},
  {tab:'CutMaster',bn:'অটো এডিট',hint:'ভিডিও দিলেই নিজে এডিট হবে'},
  {tab:'Presets',bn:'স্টাইল বেছে নিন',hint:'তৈরি স্টাইল এক ক্লিকে'},
  {tab:'Export',bn:'ডাউনলোড',hint:'তৈরি ভিডিও সেভ করুন'}]},
 {id:'video',bn:'ভিডিও',en:'Video',path:'M4 5h16v14H4zM10 9l5 3-5 3V9Z',opts:[
  {tab:'Media',bn:'ভিডিও যোগ করুন',hint:'আপলোড / গ্যালারি থেকে নিন'},
  {tab:'CutMaster',bn:'অটো এডিট',hint:'কাট, সাবটাইটেল, সাউন্ড নিজে হবে'},
  {tab:'Stock',bn:'স্টক ভিডিও',hint:'মাঝে দেখানোর ভিডিও'},
  {tab:'Layouts',bn:'লেআউট',hint:'মুখ কোথায়, কার্ড কোথায়'},
  {tab:'Transitions',bn:'ট্রানজিশন',hint:'এক দৃশ্য থেকে আরেক দৃশ্যে যাওয়া'},
  {tab:'Effects',bn:'ইফেক্ট',hint:'জুম, রঙ, ঝলক'},
  {tab:'Canvas',bn:'ক্যানভাস',hint:'টেনে বসান, বড়-ছোট করুন'},
  {tab:'Progress',bn:'প্রগ্রেস বার',hint:'কতটুকু বাকি দেখান'},
  {tab:'StudioPro',bn:'স্টুডিও প্রো',hint:'CapCut / Premiere / AE টুল'}]},
 {id:'text',bn:'লেখা',en:'Text',path:'M5 6V4h14v2M12 4v16M9 20h6',opts:[
  {tab:'Subtitle',bn:'সাবটাইটেল',hint:'কথার লেখা নিচে বসান'},
  {tab:'Text',bn:'বড় লেখা',hint:'শিরোনাম ও হিরো লেখা'},
  {tab:'Graphics',bn:'কার্ড ও আইকন',hint:'তথ্যের কার্ড, ছোট বক্স'},
  {tab:'Fine',bn:'নিখুঁত সেটিং',hint:'মাপ, রঙ, সময় ঠিকঠাক করুন'}]},
 {id:'style',bn:'স্টাইল',en:'Style',path:'M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5',opts:[
  {tab:'Presets',bn:'তৈরি স্টাইল',hint:'এক ক্লিকে পুরো লুক'},
  {tab:'Systems',bn:'সিস্টেম',hint:'ATLAS-এর তৈরি নিয়ম'},
  {tab:'Skills',bn:'স্কিল',hint:'সব স্কিল এক জায়গায়'},
  {tab:'MotionPilot',bn:'মোশন টুল',hint:'অ্যানিমেশন ও মোশন'},
  {tab:'Pro',bn:'প্রো টুল',hint:'বড় এডিটরের টুল'},
  {tab:'Audio',bn:'সাউন্ড ও মিউজিক',hint:'গান, সাউন্ড ইফেক্ট, ভলিউম'},
  {tab:'Sfx',bn:'সাউন্ড ইফেক্ট',hint:'SFX library'},
  {tab:'GraphicsBrowser',bn:'গ্রাফিক্স ব্রাউজার',hint:'৫,২৭৫ গ্রাফিক্স'},
  {tab:'ProPanels',bn:'প্রো প্যানেল',hint:'কীফ্রেম, মাস্ক, রঙ'},
  {tab:'AutoZoom',bn:'অটো জুম',hint:'পাঞ্চ-ইন'},
  {tab:'Silence',bn:'নীরবতা কাট',hint:'পজ বাদ দিন'},
  {tab:'CaptionStyle',bn:'ক্যাপশন স্টাইল',hint:'সাবটাইটেল লুক'},
  {tab:'Stock2',bn:'স্টক লাইব্রেরি',hint:'৩৪ স্টক ক্লিপ'},
  {tab:'Music2',bn:'মিউজিক লাইব্রেরি',hint:'১৩ ট্র্যাক'},
  {tab:'Beat',bn:'বিট',hint:'বিট হোল্ড ও পপ'},
  {tab:'Templates',bn:'টেমপ্লেট',hint:'১৩ শর্ট টেমপ্লেট'},
  {tab:'SafeZone',bn:'সেফ জোন',hint:'FB/YT/TikTok গাইড'},
  {tab:'Loudness',bn:'লাউডনেস',hint:'LUFS ঠিক করুন'},
  {tab:'Speed',bn:'স্পিড',hint:'স্পিড র‍্যাম্প'},
  {tab:'Filter',bn:'ফিল্টার',hint:'১৬ কালার গ্রেড'},
  {tab:'Shapes',bn:'শেপ',hint:'৩৫ শেপ'},
  {tab:'Stickers',bn:'স্টিকার',hint:'৪৮ স্টিকার'},
  {tab:'Frames',bn:'ফ্রেম',hint:'১৬ ফ্রেম'},
  {tab:'EndScreen',bn:'এন্ড স্ক্রিন',hint:'৯ এন্ড স্ক্রিন'},
  {tab:'Chart',bn:'চার্ট',hint:'ডেটা চার্ট'},
  {tab:'Countdown',bn:'কাউন্টডাউন',hint:'১৬ কাউন্টডাউন'},
  {tab:'LowerThird',bn:'লোয়ার থার্ড',hint:'১২ লোয়ার থার্ড'},
  {tab:'Waveform',bn:'ওয়েভফর্ম',hint:'অডিও ওয়েভফর্ম'},
  {tab:'Shortcuts',bn:'শর্টকাট',hint:'কীবোর্ড ম্যাপ'},
  {tab:'TextAnim',bn:'টেক্সট অ্যানিমেশন',hint:'১৬ অ্যানিমেশন'},
  {tab:'Background',bn:'ব্যাকগ্রাউন্ড',hint:'ব্লার, গ্রেডিয়েন্ট'},
  {tab:'LogoWatermark',bn:'লোগো ওয়াটারমার্ক',hint:'কোণে লোগো'},
  {tab:'ProgressBar',bn:'প্রগ্রেস বার',hint:'চ্যাপ্টার ও প্রগ্রেস'},
  {tab:'ExportBurn',bn:'এক্সপোর্ট বার্ন',hint:'ওভারলে বার্ন করুন'}]},
 {id:'download',bn:'ডাউনলোড',en:'Download',path:'M12 3v12M7 10l5 5 5-5M5 21h14',opts:[
  {tab:'Export',bn:'ভিডিও ডাউনলোড',hint:'তৈরি ভিডিও সেভ করুন'},
  {tab:'Thumbnail',bn:'থাম্বনেইল',hint:'Facebook / YouTube ছবি'},
  {tab:'Tools',bn:'সব টুল',hint:'বাকি সব অপশন'},
  {action:'save',bn:'প্রজেক্ট সেভ',hint:'কাজটা রেখে দিন'},
  {action:'load',bn:'সেভ করা কাজ খুলুন',hint:'আগের প্রজেক্ট ফিরিয়ে আনুন'},
  {action:'copy',bn:'প্রজেক্ট কপি (JSON)',hint:'অন্য জায়গায় নেওয়ার জন্য'},
  {action:'downloadJson',bn:'প্রজেক্ট ফাইল নামান',hint:'JSON ফাইল ডাউনলোড'},
  {action:'import',bn:'প্রজেক্ট ফাইল খুলুন',hint:'JSON ফাইল থেকে কাজ আনুন'}]},
];

/* Kon tab kon nav-er under-e — panel header-e breadcrumb dekhanor jonno */
export const GROUP_OF:Record<string,string>={};
for(const g of NAV_GROUPS)for(const o of g.opts)if(o.tab&&!GROUP_OF[o.tab])GROUP_OF[o.tab]=g.bn;

function Icon({path}:{path:string}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}

export default function BottomNav({tab,onTab,onAction}:{tab:EditorTab;onTab:(t:EditorTab)=>void;onAction:(a:string)=>void}){
 const [open,setOpen]=useState<string|null>(null);
 const group=NAV_GROUPS.find(g=>g.id===open)||null;
 const activeGroup=NAV_GROUPS.find(g=>g.opts.some(o=>o.tab===tab))?.id;

 useEffect(()=>{
  if(!open)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(null)};
  document.addEventListener('keydown',onKey);
  return ()=>document.removeEventListener('keydown',onKey);
 },[open]);

 const pick=(o:Opt)=>{
  setOpen(null);
  if(o.tab){onTab(o.tab);
   if(document.documentElement.dataset.viewport==='mobile')setTimeout(()=>document.getElementById('editor-panel')?.scrollIntoView({behavior:'smooth',block:'start'}),60);
  }else if(o.action)onAction(o.action);
 };

 return <>
  {group&&<div className="nav-sheet-wrap">
   <button type="button" aria-label="বন্ধ করুন" className="nav-sheet-backdrop" onClick={()=>setOpen(null)}/>
   <section className="nav-sheet" role="dialog" aria-modal="false" aria-label={group.bn+' অপশন'}>
    <div className="nav-sheet-head">
     <div><strong>{group.bn}</strong><span>{group.en} — যেটা লাগবে সেটা চাপুন</span></div>
     <button type="button" aria-label="বন্ধ করুন" onClick={()=>setOpen(null)} className="nav-sheet-close">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
     </button>
    </div>
    <div className="nav-sheet-grid">
     {group.opts.filter(o=>!o.tab||canonicalTab(o.tab)===o.tab).map(o=><button key={o.bn} type="button" onClick={()=>pick(o)}
       className={'nav-opt'+(o.tab&&o.tab===tab?' nav-opt-active':'')} aria-current={o.tab===tab?'page':undefined}>
      <strong>{o.bn}</strong><span>{o.hint}</span>
     </button>)}
    </div>
   </section>
  </div>}
  <nav className="bottom-nav" aria-label="Editor navigation">
   {NAV_GROUPS.map(g=><button key={g.id} type="button" aria-expanded={open===g.id}
     className={'bottom-nav-btn'+(open===g.id?' nav-open':activeGroup===g.id?' nav-active':'')}
     onClick={()=>setOpen(open===g.id?null:g.id)}>
    <Icon path={g.path}/><strong>{g.bn}</strong><span>{g.en}</span>
   </button>)}
  </nav>
 </>;
}
