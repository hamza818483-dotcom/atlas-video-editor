import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processPixelEffects,needsPixelEffects} from '../src/lib/pixelEffects.ts';
import {normalizeClip} from '../src/lib/editorApi.ts';
test('vignette darkens edges with transparent pixels preserved',()=>{
 const p=new Uint8ClampedArray(5*5*4).fill(255);p[3]=0;
 processPixelEffects(p,5,5,[{id:'vignette',value:100}],0);assert.equal(p[3],0);assert.equal(p[(2*5+2)*4],255);assert(p[4]<220);
});
test('sharpen emphasizes edge contrast; grain is deterministic and time-dependent',()=>{
 const p=new Uint8ClampedArray([80,80,80,255,150,150,150,255,80,80,80,255]);
 processPixelEffects(p,3,1,[{id:'sharpen',value:100}],0);assert(p[4]>150&&p[0]<80);
 const a=new Uint8ClampedArray(64).fill(128),b=a.slice(),c=a.slice();
 processPixelEffects(a,4,4,[{id:'grain',value:100}],1);processPixelEffects(b,4,4,[{id:'grain',value:100}],1);processPixelEffects(c,4,4,[{id:'grain',value:100}],2);
 assert.deepEqual(a,b);assert.notDeepEqual(a,c);assert.equal(a[3],128);
});
test('new effects and transitions normalize and remain persisted',()=>{
 const c=normalizeClip({effects:[{id:'grain',value:35},{id:'sharpen',value:300}],transitionIn:{id:'wipe',duration:.5}});
 assert(needsPixelEffects(c.effects));assert.equal(c.effects[1].value,100);assert.equal(c.transitionIn.id,'wipe');
});
