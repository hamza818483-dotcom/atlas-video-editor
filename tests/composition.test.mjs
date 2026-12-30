import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameAt,sourceTime,timelineEnd,maxDuration,rippleDelete} from '../src/lib/composition.ts';
import {splitClips,createClipHistory,clipHistoryReducer} from '../src/lib/clipHistory.ts';
import {normalizeClip} from '../src/lib/editorApi.ts';
const clip={id:'v',track:'video',title:'source',color:'#fff',src:'file.webm',mediaKind:'video',start:2,duration:4,sourceOffset:1,sourceDuration:10,rate:2,volume:.5};
test('source offset follows exact splits and rate, including undo',()=>{
 const split=splitClips([clip],3.25,'v',()=> 'right');
 assert.equal(split[1].sourceOffset,3.5);assert.equal(sourceTime(split[1],4),5);assert.equal(sourceTime(clip,4),5);
 assert.equal(maxDuration(clip),4.5);
 const h=clipHistoryReducer(createClipHistory([clip]),{type:'edit',update:split});
 assert.deepEqual(clipHistoryReducer(h,{type:'undo'}).present,[clip]);
});
test('composition resolves gaps, overlapping audio, muting and boundaries',()=>{
 const sound={...clip,id:'a',track:'audio',mediaKind:'audio',start:0,duration:3,rate:1};
 const muted={...clip,id:'m',muted:true};
 assert.deepEqual(frameAt([clip,sound,muted],1).visual,[]);
 assert.deepEqual(frameAt([clip,sound,muted],2.5).audible.map(c=>c.id),['v','a']);
 assert.deepEqual(frameAt([clip,sound,muted],6).visual,[]);
 assert.equal(timelineEnd([clip,sound]),6);
});
test('ripple delete closes same-track gap without moving audio',()=>{
 const next={...clip,id:'next',start:6};const audio={...clip,id:'a',track:'audio',start:6};
 const result=rippleDelete([clip,next,audio],'v');
 assert.equal(result[0].start,2);assert.equal(result[1].start,6);
 assert.equal(result[0].sourceOffset,1);
});
test('project normalization retains bounded source metadata',()=>{
 const c=normalizeClip({...clip,mediaKey:'local-id'});
 assert.equal(c.mediaKey,'local-id');assert.equal(c.sourceDuration,10);assert.equal(c.sourceOffset,1);assert.equal(c.rate,2);
 assert.equal(normalizeClip({...clip,rate:100,volume:-2,start:Infinity}).rate,4);
 assert.equal(normalizeClip({...clip,volume:-2,start:Infinity}).volume,0);
});
