import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeClip} from '../src/lib/editorApi.ts';
import {transformAt,writeKeyframe,audioLevel} from '../src/lib/clipVisuals.ts';
import {splitClips} from '../src/lib/clipHistory.ts';
const base={id:'v',track:'video',title:'test',color:'#fff',start:2,duration:4,src:'clip.webm',sourceOffset:1,rate:2};
test('transform interpolates in source time and survives splits',()=>{
 let c=normalizeClip({...base,transform:{opacity:100,scale:100}});
 c={...c,keyframes:writeKeyframe(c,2,{scale:100,opacity:100})};
 c={...c,keyframes:writeKeyframe(c,6,{scale:200,opacity:0})};
 assert.equal(transformAt(c,4).scale,150);assert.equal(transformAt(c,4).opacity,50);
 const right=splitClips([c],4,'v',()=> 'right')[1];
 assert.equal(transformAt(right,5).scale,transformAt(c,5).scale);
 assert.equal(transformAt({...right,start:10},11).opacity,transformAt(c,5).opacity);
});
test('normalization sanitizes transforms, invalid effects, duplicate keyframes and fades',()=>{
 const c=normalizeClip({...base,transform:{scale:999,rotation:-999},keyframes:[{at:3,scale:150},{at:1,opacity:0},{at:3,scale:190},{at:-1}],effects:[{id:'constructor',value:5},{id:'warm-grade',value:300}],fadeIn:900,fadeOut:-1});
 assert.equal(c.transform.scale,250);assert.equal(c.transform.rotation,-180);
 assert.deepEqual(c.keyframes.map(k=>[k.at,k.scale]),[[1,100],[3,190]]);
 assert.deepEqual(c.effects,[{id:'warm-grade',value:100}]);assert.equal(c.fadeIn,60);assert.equal(c.fadeOut,0);
});
test('audio fades and music bus multiply clip volume',()=>{
 const c={...base,volume:.8,fadeIn:1,fadeOut:1};
 assert.equal(audioLevel(c,2,.5),0);assert.equal(audioLevel(c,2.5,.5),.2);
 assert.equal(audioLevel(c,4,.5),.4);assert.equal(audioLevel(c,5.5,.5),.2);assert.equal(audioLevel(c,6,.5),0);
});
test('split does not replay the first clip entrance transition',()=>{
 const c=normalizeClip({...base,transitionIn:{id:'fade',duration:9}});
 assert.equal(c.transitionIn.duration,2);
 const [left,right]=splitClips([c],4,'v',()=> 'right');
 assert.equal(left.transitionIn.id,'fade');assert.equal(right.transitionIn,undefined);
});
