import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateTimeline } from '../src/timeline/schema.ts';
import { applyTimelineCommand, createTimelineHistory, timelineHistoryReducer } from '../src/timeline/engine.ts';

const initial = () => migrateTimeline([{ id: 'a', track: 'video', title: 'A', start: 1, duration: 4 }]);
const cmd = (s, c) => applyTimelineCommand(s, c);
test('legacy migration is frame based and preserves empty projects', () => {
  const s = initial(); assert.equal(s.schemaVersion, 2); assert.equal(s.clips[0].startFrame, 30);
  assert.equal(s.clips[0].sourceOutFrame, 120); assert.equal(migrateTimeline([]).clips.length, 0);
});
test('move, trim, split preserve source ranges', () => {
  let s = initial();
  s = cmd(s, { type: 'moveClip', clipId: 'a', toFrame: 60, snap: false });
  assert.equal(s.clips[0].start, 2);
  s = cmd(s, { type: 'trimClip', clipId: 'a', edge: 'start', toFrame: 90, snap: false });
  assert.equal(s.clips[0].sourceInFrame, 30); assert.equal(s.clips[0].durationFrames, 90);
  s = cmd(s, { type: 'splitClip', clipId: 'a', atFrame: 120, newClipId: 'b' });
  assert.equal(s.clips.length, 2); assert.equal(s.clips[0].sourceOutFrame, s.clips[1].sourceInFrame);
  assert.equal(s.clips[0].durationFrames + s.clips[1].durationFrames, 90);
});
test('lock rejects edits, ripple and atomic batch', () => {
  let s = initial();
  s = cmd(s, { type: 'updateTrack', trackId: s.clips[0].trackId, patch: { locked: true } });
  assert.equal(cmd(s, { type: 'deleteClip', clipId: 'a' }), s);
  const before = initial();
  const after = cmd(before, { type: 'batch', commands: [{ type: 'deleteClip', clipId: 'a' }, { type: 'deleteClip', clipId: 'missing' }] });
  assert.equal(after, before);
});
test('snap uses marker and clip boundaries', () => {
  let s = initial();
  s = cmd(s, { type: 'addMarker', marker: { id: 'm', frame: 200, label: 'M' } });
  s = cmd(s, { type: 'moveClip', clipId: 'a', toFrame: 198, snap: true });
  assert.equal(s.clips[0].startFrame, 200);
});
test('undo/redo preserves current playhead and no-op preserves redo', () => {
  let h = createTimelineHistory(initial());
  h = timelineHistoryReducer(h, { type: 'command', command: { type: 'deleteClip', clipId: 'a' } });
  h = timelineHistoryReducer(h, { type: 'command', command: { type: 'seek', frame: 75 } });
  h = timelineHistoryReducer(h, { type: 'undo' }); assert.equal(h.present.clips.length, 1); assert.equal(h.present.playheadFrame, 75);
  const future = h.future;
  h = timelineHistoryReducer(h, { type: 'command', command: { type: 'deleteClip', clipId: 'missing' } });
  assert.equal(h.future, future);
  h = timelineHistoryReducer(h, { type: 'redo' }); assert.equal(h.present.clips.length, 0);
});

test('dynamic tracks and add-at-playhead are undoable', () => {
  let h = createTimelineHistory(initial());
  const track = { id: 'video-2', kind: 'video', name: 'Video 2', locked: false, muted: false, hidden: false };
  h = timelineHistoryReducer(h, { type: 'command', command: { type: 'seek', frame: 150 } });
  h = timelineHistoryReducer(h, { type: 'command', command: { type: 'batch', commands: [
    { type: 'addTrack', track },
    { type: 'addClip', clip: { id: 'b', track: 'video', trackId: track.id, title: 'B', duration: 2 }, atFrame: 150 },
  ] } });
  assert.equal(h.present.clips.find(c => c.id === 'b').startFrame, 150);
  assert.equal(h.present.tracks.length, 8);
  h = timelineHistoryReducer(h, { type: 'undo' });
  assert.equal(h.present.clips.some(c => c.id === 'b'), false);
  assert.equal(h.present.tracks.length, 7);
});
test('end trim cannot exceed source duration and can be restored', () => {
  let s = migrateTimeline({ clips: [{ id: 'a', track: 'video', title: 'A', start: 0, duration: 2, sourceInFrame: 30, sourceOutFrame: 90, sourceDurationFrames: 150 }] });
  s = cmd(s, { type: 'trimClip', clipId: 'a', edge: 'end', toFrame: 500, snap: false });
  assert.equal(s.clips[0].sourceOutFrame, 150);
  s = cmd(s, { type: 'trimClip', clipId: 'a', edge: 'end', toFrame: 60, snap: false });
  assert.equal(s.clips[0].sourceOutFrame, 90);
});
test('ripple delete shifts later clips and markers, but locked tracks block all-track ripple', () => {
  let s = migrateTimeline({ clips: [
    { id: 'a', track: 'video', title: 'A', start: 0, duration: 2 },
    { id: 'b', track: 'video', title: 'B', start: 2, duration: 2 },
    { id: 'c', track: 'audio', title: 'C', start: 2, duration: 2 },
  ], markers: [{ id: 'm', frame: 90, label: 'M' }] });
  const locked = cmd(s, { type: 'updateTrack', trackId: 'track-audio-1', patch: { locked: true } });
  assert.equal(cmd(locked, { type: 'rippleDelete', clipId: 'a', scope: 'all' }), locked);
  s = cmd(s, { type: 'rippleDelete', clipId: 'a', scope: 'all' });
  assert.equal(s.clips.find(c => c.id === 'b').startFrame, 0);
  assert.equal(s.clips.find(c => c.id === 'c').startFrame, 0);
  assert.equal(s.markers[0].frame, 30);
});
test('legacy updates cannot alter locked clips', () => {
  let s = initial();
  s = cmd(s, { type: 'updateTrack', trackId: 'track-video-1', patch: { locked: true } });
  const next = cmd(s, { type: 'replaceClips', clips: s.clips.map(c => ({ ...c, start: 9 })) });
  assert.equal(next, s);
});

test('rate-aware split preserves source timing', () => {
  let s=migrateTimeline({clips:[{id:'r',track:'video',title:'R',start:0,duration:4,rate:2,sourceOffset:1,sourceDuration:20}]});
  assert.equal(s.clips[0].sourceInFrame,30);assert.equal(s.clips[0].sourceOutFrame,270);
  s=cmd(s,{type:'splitClip',clipId:'r',atFrame:60,newClipId:'r2'});
  assert.equal(s.clips[0].sourceOutFrame,s.clips[1].sourceInFrame);assert.equal(s.clips[0].sourceOutFrame,150);
});
