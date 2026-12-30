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

test('track mute hide and solo are shared by preview and export and undoable', async()=>{
  const {frameAt}=await import('../src/lib/composition.ts');
  let s=migrateTimeline([{id:'v',track:'video',title:'V',start:0,duration:3,src:'v.webm'},{id:'a',track:'audio',title:'A',start:0,duration:3,src:'a.wav'},{id:'t',track:'text',title:'T',text:'hello',start:0,duration:3}]);
  const ids=key=>frameAt(s.clips,1,s.tracks)[key].map(c=>c.id);
  assert.deepEqual(ids('visual'),['v']);assert.deepEqual(ids('audible'),['v','a']);assert.deepEqual(ids('text'),['t']);
  s=cmd(s,{type:'updateTrack',trackId:'track-video-1',patch:{muted:true}});
  assert.deepEqual(ids('visual'),['v']);assert.deepEqual(ids('audible'),['a']);
  s=cmd(s,{type:'updateTrack',trackId:'track-video-1',patch:{muted:false,hidden:true}});
  assert.deepEqual(ids('visual'),[]);assert.deepEqual(ids('audible'),['v','a']);
  s=cmd(s,{type:'updateTrack',trackId:'track-text-1',patch:{solo:true}});
  assert.deepEqual(ids('audible'),[]);assert.deepEqual(ids('text'),['t']);
  const restored=migrateTimeline(JSON.parse(JSON.stringify(s)));assert.equal(restored.tracks.find(t=>t.kind==='text').solo,true);
  let h=createTimelineHistory(s);h=timelineHistoryReducer(h,{type:'command',command:{type:'updateTrack',trackId:'track-text-1',patch:{solo:false}}});h=timelineHistoryReducer(h,{type:'undo'});assert.equal(h.present.tracks.find(t=>t.kind==='text').solo,true);
});
test('legacy copy and silence cuts update frame ranges instead of copying stale frame fields',()=>{
  const s=migrateTimeline([{id:'a',track:'video',title:'A',start:0,duration:8,sourceDuration:8,sourceOffset:0,mediaKey:'asset'}]);
  const c=s.clips[0];const next=cmd(s,{type:'replaceClips',clips:[{...c,duration:2},{...c,id:'b',start:2,duration:2,sourceOffset:4}]});
  assert.deepEqual(next.clips.map(v=>[v.startFrame,v.durationFrames,v.sourceInFrame]),[[0,60,0],[60,60,120]]);
});

test('grouped clips move together across tracks, respect locks, delete and undo atomically',()=>{
 let s=migrateTimeline([{id:'a',title:'Video',track:'video',start:2,duration:4},{id:'b',title:'Audio',track:'audio',start:1,duration:4}]);
 s=cmd(s,{type:'groupClips',clipIds:['a','b'],groupId:'g'});
 assert.deepEqual(s.clips.map(c=>c.groupId),['g','g']);
 s=cmd(s,{type:'moveClip',clipId:'a',toFrame:0,snap:false});
 assert.deepEqual(s.clips.map(c=>c.startFrame),[30,0]);
 const locked=cmd(s,{type:'updateTrack',trackId:'track-audio-1',patch:{locked:true}});
 assert.equal(cmd(locked,{type:'moveClip',clipId:'a',toFrame:120}),locked);
 assert.equal(cmd(locked,{type:'deleteClip',clipId:'a'}),locked);
 assert.equal(cmd(s,{type:'rippleDelete',clipId:'a'}),s);
 let h=createTimelineHistory(s);h=timelineHistoryReducer(h,{type:'command',command:{type:'deleteClip',clipId:'a'}});
 assert.equal(h.present.clips.length,0);h=timelineHistoryReducer(h,{type:'undo'});assert.equal(h.present.clips.length,2);
 const ungrouped=cmd(h.present,{type:'ungroupClips',clipId:'b'});
 assert.deepEqual(ungrouped.clips.map(c=>c.groupId),[undefined,undefined]);
});

test('nested clips keep source ranges, render leaves after moving and trimming, and unnest undoably',async()=>{
 const {flattenCompoundClips,stripBlobUrls}=await import('../src/timeline/compound.ts');
 let s=migrateTimeline([{id:'video',title:'V',track:'video',start:2,duration:4,sourceOffset:1,sourceDuration:8,src:'blob:test',mediaKey:'v'},{id:'audio',title:'A',track:'audio',start:3,duration:2,src:'a.wav'}]);
 s=cmd(s,{type:'nestClips',clipIds:['video','audio'],clipId:'nest',title:'Nested'});
 assert.equal(s.clips.length,1);assert.equal(s.clips[0].compound.children.length,2);
 let flat=flattenCompoundClips(s.clips,s.fps);
 assert.deepEqual(flat.map(c=>[c.start,c.duration,c.sourceOffset]),[[2,4,1],[3,2,0]]);
 s=cmd(s,{type:'moveClip',clipId:'nest',toFrame:120,snap:false});
 s=cmd(s,{type:'trimClip',clipId:'nest',edge:'start',toFrame:150,snap:false});
 flat=flattenCompoundClips(s.clips,s.fps);
 assert.deepEqual(flat.map(c=>[c.start,c.duration,c.sourceOffset]),[[5,3,2],[5,2,0]]);
 const saved=migrateTimeline(JSON.parse(JSON.stringify({...s,clips:stripBlobUrls(s.clips)})));
 assert.equal(saved.clips[0].compound.children[0].src,undefined);
 assert.equal(saved.clips[0].compound.children[0].mediaKey,'v');
 let h=createTimelineHistory(s);h=timelineHistoryReducer(h,{type:'command',command:{type:'unnestClip',clipId:'nest'}});
 assert.deepEqual(h.present.clips.map(c=>[c.start,c.duration,c.sourceOffset]),flat.map(c=>[c.start,c.duration,c.sourceOffset]));
 h=timelineHistoryReducer(h,{type:'undo'});assert.equal(h.present.clips[0].compound.children.length,2);
});

test('static text and image durations can extend while real video remains source bounded',()=>{
 let s=migrateTimeline([{id:'t',track:'text',title:'Title',text:'abc',start:2,duration:2},{id:'image',track:'stock',mediaKind:'image',title:'Image',start:2,duration:2},{id:'v',track:'video',mediaKind:'video',title:'Video',start:2,duration:2,sourceDuration:2}]);
 s=cmd(s,{type:'trimClip',clipId:'t',edge:'end',toFrame:180,snap:false});assert.equal(s.clips[0].duration,4);
 s=cmd(s,{type:'trimClip',clipId:'image',edge:'start',toFrame:0,snap:false});assert.equal(s.clips[1].duration,4);
 assert.equal(cmd(s,{type:'trimClip',clipId:'v',edge:'end',toFrame:180,snap:false}),s);
});

test('asynchronous media registration does not create an undo entry or discard media metadata',()=>{
  let h=createTimelineHistory(migrateTimeline([]));
  h=timelineHistoryReducer(h,{type:'command',command:{type:'addClip',clip:{id:'audio',track:'audio',title:'Imported',duration:1}}});
  h=timelineHistoryReducer(h,{type:'command',command:{type:'registerMedia',media:{id:'asset',name:'Audio',mime:'audio/wav',size:10,lastModified:0}}});
  assert.equal(h.past.length,1);
  h=timelineHistoryReducer(h,{type:'undo'});assert.equal(h.present.clips.length,0);assert.equal(h.present.media[0].id,'asset');
  h=timelineHistoryReducer(h,{type:'redo'});assert.equal(h.present.clips.length,1);assert.equal(h.present.media[0].id,'asset');
});
