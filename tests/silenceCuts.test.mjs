import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applySilenceCuts} from '../src/lib/applySilenceCuts.ts';
import {sourceTime} from '../src/lib/composition.ts';
const c={id:'v',mediaKey:'source',track:'video',title:'recording',color:'#fff',start:3,duration:8,sourceDuration:8};
const segments=[{sourceStart:0,sourceEnd:2},{sourceStart:5,sourceEnd:8}];
test('silence cuts create contiguous source-backed clips without touching other tracks',()=>{
 const text={id:'text',start:7,duration:1,track:'text',title:'Independent caption',color:'#fff'};
 const result=applySilenceCuts([c,text],'source',segments,()=> 'right');
 assert.deepEqual(result.map(x=>[x.id,x.start,x.duration]),[['v',3,2],['right',5,3],['text',7,1]]);
 assert.equal(sourceTime(result[1],6),6);assert.equal(result[2],text);
});
test('silence plan cannot overwrite an already edited clip or entire media',()=>{
 assert.equal(applySilenceCuts([{...c,duration:4}],'source',segments,()=> 'right'),null);
 assert.equal(applySilenceCuts([c],'source',[],()=> 'right'),null);
 assert.equal(applySilenceCuts([c],'source',[{sourceStart:0,sourceEnd:8}],()=> 'right'),null);
});
