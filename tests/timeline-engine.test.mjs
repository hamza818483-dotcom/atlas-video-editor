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
