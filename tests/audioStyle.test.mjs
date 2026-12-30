import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAudioStyle,audioAt,writeAudioKeyframe,dbToGain} from '../src/lib/audioStyle.ts';
import {measureSamples,peakGain} from '../src/lib/audioAnalysis.ts';
import {normalizeClip} from '../src/lib/editorApi.ts';
import {audioLevel} from '../src/lib/clipVisuals.ts';
import {migrateTimeline} from '../src/timeline/schema.ts';
import {splitClips} from '../src/lib/clipHistory.ts';
import {trackChannels} from '../src/lib/composition.ts';
const clip={id:'a',title:'Audio',track:'audio',color:'#fff',start:2,duration:4,sourceOffset:1,rate:2,volume:0,src:'tone.wav'};
test('Audio style validates unsafe or malformed input and migrates old projects',()=>{
 const style=normalizeAudioStyle({pan:3,lowDb:-200,ratio:Infinity,compressor:'yes',keyframes:[{at:2,pan:10,volume:2},{at:2,pan:-.25,volume:.3},{at:-1},{at:4,volume:.5,easing:'hold'},null]});
 assert.equal(style.pan,1);assert.equal(style.lowDb,-18);assert.equal(style.ratio,4);assert.equal(style.compressor,false);
 assert.deepEqual(style.keyframes,[{at:2,pan:-.25,volume:.3,easing:'linear'},{at:4,pan:0,volume:.5,easing:'hold'}]);
 assert.deepEqual(migrateTimeline([normalizeClip({...clip,audioStyle:style})]).clips[0].audioStyle,style);
 assert.equal(migrateTimeline([clip]).clips[0].audioStyle,undefined);
});
test('Source-time audio keys interpolate, split and move without destructive edits',()=>{
 let c=normalizeClip(clip);
 c={...c,audioStyle:writeAudioKeyframe(c,2,{volume:0,pan:-1})};
 c={...c,audioStyle:writeAudioKeyframe(c,6,{volume:1,pan:1})};
 assert.equal(trackChannels(c).audio,true);
 assert.deepEqual(audioAt(c,4),{volume:.5,pan:0});
 assert.equal(audioLevel(c,4,.5),.25);
 const right=splitClips([c],4,'a',()=> 'r')[1];
 assert.deepEqual(audioAt(right,5),audioAt(c,5));
 assert.deepEqual(audioAt({...right,start:10},11),audioAt(c,5));
 const hold={...c,audioStyle:writeAudioKeyframe(c,2,{easing:'hold'})};
 assert.equal(audioAt(hold,4).volume,0);assert.equal(audioAt(hold,6).volume,1);
});
test('Peak and RMS measure only the source range; silent normalization fails explicitly',()=>{
 const data=Float32Array.of(1,1,.5,-.5,.25,-.25),m=measureSamples([data],2,1,2);
 assert(Math.abs(m.peakDb+6.0206)<.001);assert.equal(m.peakDb,m.rmsDb);assert(Math.abs(peakGain(m)-5.0206)<.001);
 assert.equal(dbToGain(0),1);assert(Math.abs(dbToGain(-6)-.501187)<.001);
 assert.throws(()=>peakGain(measureSamples([Float32Array.of(0,0)],2,0,1)),/Silent/);
});
