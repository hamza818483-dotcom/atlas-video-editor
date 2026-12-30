import {test} from 'node:test';
import assert from 'node:assert/strict';
import {graphemes,normalizeTextMotion,normalizeTextStyle,motionPose,textMotionProgress,TEXT_MOTION_IDS} from '../src/lib/textMotion.ts';
import {normalizeClip} from '../src/lib/editorApi.ts';
import {migrateTimeline} from '../src/timeline/schema.ts';
import {applyTimelineCommand} from '../src/timeline/engine.ts';
test('Text styling and animations are normalized and persisted with clips',()=>{
 const style=normalizeTextStyle({weight:1111,tracking:-2,leading:1.6,strokeColor:'bad',strokeWidth:.9,background:'#ff0000',backgroundOpacity:2});
 assert.deepEqual(style,{weight:900,tracking:-.05,leading:1.6,strokeWidth:.15,strokeColor:'#000000',background:'#ff0000',backgroundOpacity:1});
 assert.equal(normalizeTextMotion({id:'unknown'}),undefined);
 const anim=normalizeTextMotion({id:'typewriter',duration:2,sourceOrigin:0});
 const c=normalizeClip({id:'text',track:'text',text:'বাংলা',start:1,duration:4,textStyle:style,textMotion:anim});
 const d=migrateTimeline([c]).clips[0];assert.deepEqual(d.textMotion,anim);assert.deepEqual(d.textStyle,style);
 const right=applyTimelineCommand(migrateTimeline([c]),{type:'splitClip',clipId:'text',atFrame:90,newClipId:'right'}).clips[1];assert.equal(textMotionProgress(right,3.5),textMotionProgress(c,3.5));
});
test('All 16 text motion presets have finite deterministic poses and safe Unicode segmentation',()=>{
 assert.equal(TEXT_MOTION_IDS.length,16);
 for(const id of TEXT_MOTION_IDS)for(const t of [0,.2,.5,1,9])assert(Object.values(motionPose(id,t)).every(Number.isFinite));
 const text='বাংলা ক্ষি English 👩‍💻';const runs=graphemes(text);
 assert.equal(runs.join(''),text);assert(runs.includes('👩‍💻'));assert(runs.includes('ক্ষি'));assert.equal(graphemes('e\u0301').length,1);
});
