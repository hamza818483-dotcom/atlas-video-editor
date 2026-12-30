import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClipHistory, clipHistoryReducer, splitClips, splitTargets, CLIP_HISTORY_LIMIT } from '../src/lib/clipHistory.ts';

const a = { id: 'a', track: 'video', title: 'Video', start: 1.25, duration: 8.4, color: '#fff', src: 'demo.mp4' };
const b = { id: 'b', track: 'audio', title: 'Audio', start: 0, duration: 12, color: '#000' };
const edit = (history, update) => clipHistoryReducer(history, {type: 'edit', update});
const undo = history => clipHistoryReducer(history, {type: 'undo'});
const redo = history => clipHistoryReducer(history, {type: 'redo'});

test('add, move, trim and delete can undo and redo in order', () => {
  let h = createClipHistory([a]);
  const steps = [[a,b], [{...a,start:2},b], [{...a,start:2,duration:4},b], [b]];
  for (const step of steps) h = edit(h, step);
  for (const step of [steps[2],steps[1],steps[0],[a]]) {
    h = undo(h); assert.deepEqual(h.present,step);
  }
  for (const step of steps) {h = redo(h); assert.deepEqual(h.present,step);}
});

test('no-op edits preserve redo; a real edit clears redo', () => {
  let h = undo(edit(createClipHistory([a]), [a,b]));
  assert.strictEqual(edit(h, prev => prev.map(c => ({...c}))), h);
  assert.deepEqual(redo(h).present, [a,b]);
  h = edit(h, prev => [...prev,{...b,id:'next'}]);
  assert.equal(h.future.length, 0);
});

test('new project clears history; history is bounded', () => {
  let h = createClipHistory([a]);
  for (let n=0;n<CLIP_HISTORY_LIMIT+10;n++) h = edit(h,[{...a,start:n}]);
  assert.equal(h.past.length, CLIP_HISTORY_LIMIT);
  h = clipHistoryReducer(h,{type:'reset',clips:[]});
  assert.deepEqual(h, createClipHistory([]));
  assert.strictEqual(undo(h),h);
});

test('selected split preserves duration, source fields and other clips', () => {
  const t=4.357;
  const result=splitClips([a,b],t,'a',()=> 'a-right');
  assert.equal(result.length, 3);
  assert.equal(result[0].id, 'a');
  assert.equal(result[1].id, 'a-right');
  assert.equal(result[1].start, t);
  assert.ok(Math.abs(result[0].duration+result[1].duration-a.duration)<1e-10);
  assert.equal(result[1].src, a.src);
  assert.strictEqual(result[2],b);
});

test('a selected clip outside the playhead is never split; no selection splits all crossing clips', () => {
  const clips=[a,b]; let id=0;
  assert.equal(splitTargets(clips,0.5,'a').length,0);
  assert.strictEqual(splitClips(clips,0.5,'a',()=>String(++id)),clips);
  assert.equal(splitTargets(clips,1.35,'a').length,0); // too close to start
  assert.equal(splitTargets(clips,NaN,null).length,0);
  assert.equal(splitClips(clips,5,null,()=>String(++id)).length,4);
});
