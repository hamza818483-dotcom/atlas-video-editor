import {useState} from 'react';
import type {Clip} from '../types';
import {parseSrt,generateSrt} from '../auto/captions';
import {newClipId} from '../lib/editorApi';
export default function TimelineSubtitles({clips,onImport}:{clips:Clip[];onImport:(clips:Clip[])=>void}){
 const [status,setStatus]=useState('');
 const text=clips.filter(c=>c.track==='text'&&(c.text||c.hero)).sort((a,b)=>a.start-b.start);
 return <section className="card space-y-2 p-3">
  <h3 className="label">Timeline subtitles (SRT)</h3>
  <p className="muted text-xs">Import UTF-8 Bengali or English subtitles as editable text clips. Exports the timing of timeline text clips.</p>
  <label className="btn2 block cursor-pointer">Import SRT<input className="block w-full text-xs mt-1" aria-label="Import SRT" type="file" accept=".srt,text/plain" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>1024*1024)throw new Error('SRT exceeds 1 MB');const cues=parseSrt(await file.text());if(!cues.length)throw new Error('No valid subtitle cues');if(cues.length>2000)throw new Error('Maximum 2000 cues per import');onImport(cues.map(c=>({id:newClipId(),track:'text',title:c.text,start:c.start,duration:c.end-c.start,color:'#7A4E38',text:c.text,textFont:'Hind Siliguri',textSize:64,textPosition:'bottom'})));setStatus('Imported '+cues.length+' subtitle clips')}catch(err){setStatus(String(err))}}}/></label>
  <button className="btn2" disabled={!text.length} onClick={()=>{const srt=generateSrt(text.map((c,i)=>({id:i+1,start:c.start,end:c.start+c.duration,text:[c.text,c.hero].filter(Boolean).join('\n'),words:[]})));const url=URL.createObjectURL(new Blob([srt],{type:'application/x-subrip;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='atlas-timeline.srt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus('Exported '+text.length+' subtitle clips')}}>Export SRT</button>
  {status&&<p className="text-xs" role="status">{status}</p>}
 </section>
}
