import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monoWav} from '../src/lib/voiceover.ts';
test('Voiceover WAV has valid mono PCM header and signed samples',()=>{
 const v=new DataView(monoWav([Float32Array.of(0,-1,1,.5),Float32Array.of(0,-1,1,-.5)],48000));
 assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),48000);assert.equal(v.getUint32(40,true),8);
 assert.equal(v.getInt16(44,true),0);assert.equal(v.getInt16(46,true),-32768);assert.equal(v.getInt16(48,true),32767);assert.equal(v.getInt16(50,true),0);
 assert.throws(()=>monoWav([],48000),/Empty/);
});
