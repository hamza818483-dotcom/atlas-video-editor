import test from 'node:test';
import assert from 'node:assert/strict';
import {karaokeFillProgress,karaokeWordState,isKaraokeId,karaokeWordStyle,KARAOKE_SPOKEN_COLOR,KARAOKE_DIM_OPACITY} from '../src/lib/subtitleAnim.ts';

test('karaoke aliases, exact onset, continuous fill, completed colour',()=>{
 const word={word:'বাংলা',start:1,end:1.5};
 for(const id of ['karaoke','karaoke-locked','karaoke-purple'])assert.equal(isKaraokeId(id),true);
 assert.equal(isKaraokeId('pop'),false);
 assert.equal(karaokeWordState(word,.99),'upcoming');
 assert.equal(karaokeWordState(word,1),'spoken');
 assert.equal(karaokeFillProgress(word,1),0);
 assert.ok(Math.abs(karaokeFillProgress(word,1.06)-.5)<1e-8);
 assert.equal(karaokeFillProgress(word,1.2),1);
 assert.equal(karaokeWordState(word,1.5),'done');
 assert.equal(karaokeWordStyle(word,.99).opacity,KARAOKE_DIM_OPACITY);
 assert.equal(karaokeWordStyle(word,1.5).color,KARAOKE_SPOKEN_COLOR);
 assert.match(karaokeWordStyle(word,1.06).backgroundImage,/linear-gradient/);
 assert.equal(karaokeWordStyle(word,1.5).backgroundColor,undefined);
});
test('short word completes at its own end rather than spilling into the next word',()=>{
 const word={word:'Hi',start:1,end:1.04};
 assert.ok(Math.abs(karaokeFillProgress(word,1.02)-.5)<1e-8);
 assert.equal(karaokeFillProgress(word,1.04),1);
});
