import {expandCompound,nestedTrackIds} from './compound.ts';
import type { Clip, TrackKind } from '../types.ts';
import { secondsToFrame, frameToSeconds, normalizeTimelineClip, type TimelineClip, type TimelineMarker, type TimelineMedia, type TimelineState, type TimelineTrack } from './schema.ts';

export type TimelineCommand =
  | { type: 'addTrack'; track: TimelineTrack }
  | { type: 'updateTrack'; trackId: string; patch: Partial<Pick<TimelineTrack, 'name' | 'locked' | 'muted' | 'hidden' | 'solo'>> }
  | { type: 'removeTrack'; trackId: string }
  | { type: 'addClip'; clip: Partial<Clip> & Pick<Clip, 'id' | 'track' | 'title'>; atFrame?: number }
  | { type: 'moveClip'; clipId: string; toFrame: number; trackId?: string; snap?: boolean }
  | { type: 'trimClip'; clipId: string; edge: 'start' | 'end'; toFrame: number; snap?: boolean }
  | { type: 'splitClip'; clipId: string; atFrame: number; newClipId: string }
  | { type: 'deleteClip'; clipId: string }
  | { type: 'groupClips'; clipIds: string[]; groupId: string }
  | { type: 'ungroupClips'; clipId: string }
  | { type: 'nestClips'; clipIds: string[]; clipId: string; title: string }
  | { type: 'unnestClip'; clipId: string }
  | { type: 'rippleDelete'; clipId: string; scope?: 'track' | 'all' }
  | { type: 'addMarker'; marker: TimelineMarker }
  | { type: 'deleteMarker'; markerId: string }
  | { type: 'registerMedia'; media: TimelineMedia }
  | { type: 'seek'; frame: number }
  | { type: 'setZoom'; zoom: number }
  | { type: 'replaceClips'; clips: Clip[] }
  | { type: 'batch'; commands: TimelineCommand[] };

const frame = (n: number) => Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
const end = (c: TimelineClip) => c.startFrame + c.durationFrames;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const trackFor = (s: TimelineState, id: string) => s.tracks.find(t => t.id === id);
const unlocked = (s: TimelineState, c: TimelineClip) => nestedTrackIds(c).every(id=>trackFor(s,id)?.locked===false);
const groupMembers = (s:TimelineState,c:TimelineClip) => c.groupId ? s.clips.filter(x=>x.groupId===c.groupId) : [c];
const withClip = (c: TimelineClip, patch: Partial<TimelineClip>, fps: number): TimelineClip => {
  const n = { ...c, ...patch };
  return { ...n, start: frameToSeconds(n.startFrame, fps), duration: frameToSeconds(n.durationFrames, fps), sourceOffset: frameToSeconds(n.sourceInFrame, fps), sourceDuration: frameToSeconds(n.sourceDurationFrames, fps) };
};

export function snapFrame(state: TimelineState, target: number, excludeClipId?: string, thresholdFrames = Math.max(1, Math.round(state.fps * 0.15))): number {
  const t = frame(target);
  const points = [0, state.playheadFrame, ...state.markers.map(m => m.frame)];
  const excludedGroup=state.clips.find(c=>c.id===excludeClipId)?.groupId;
  for (const c of state.clips) if (c.id !== excludeClipId && (!excludedGroup||c.groupId!==excludedGroup)) points.push(c.startFrame, end(c));
  let best = t, distance = thresholdFrames + 1;
  for (const p of points) {
    const d = Math.abs(p - t);
    if (d <= thresholdFrames && d < distance) { best = p; distance = d; }
  }
  return best;
}

function replaceClips(state: TimelineState, clips: Clip[]): TimelineState {
  const old = new Map(state.clips.map(c => [c.id, c]));
  // Legacy clients can clone a clip and change seconds without resetting its frame fields.
  // Seconds are authoritative in this compatibility bridge; command edits use integer frames.
  if (new Set(clips.map(c => c.id)).size !== clips.length) return state;
  const next = clips.map(c => normalizeTimelineClip({
    ...c,
    startFrame: secondsToFrame(c.start, state.fps),
    durationFrames: Math.max(1, secondsToFrame(c.duration, state.fps)),
    sourceInFrame: secondsToFrame(c.sourceOffset ?? 0, state.fps),
    sourceDurationFrames: c.sourceDuration === undefined ? undefined : secondsToFrame(c.sourceDuration, state.fps),
  }, state.fps, state.tracks, old.get(c.id)));
  // The legacy bridge may not edit, move, add or remove clips on a locked track.
  const locked = new Set(state.tracks.filter(t => t.locked).map(t => t.id));
  const before = state.clips.filter(c => nestedTrackIds(c).some(id=>locked.has(id)));
  const after = next.filter(c => nestedTrackIds(c).some(id=>locked.has(id)));
  if (!same(before, after)) return state;
  if (next.some(c => !state.tracks.some(t => t.id === c.trackId))) return state;
  return same(state.clips, next) ? state : { ...state, clips: next };
}

export function applyTimelineCommand(state: TimelineState, command: TimelineCommand): TimelineState {
  switch (command.type) {
    case 'seek': {
      const playheadFrame = frame(command.frame);
      return playheadFrame === state.playheadFrame ? state : { ...state, playheadFrame };
    }
    case 'setZoom': {
      if (!Number.isFinite(command.zoom)) return state;
      const zoom = Math.min(320, Math.max(16, command.zoom));
      return zoom === state.zoom ? state : { ...state, zoom };
    }
    case 'addTrack': {
      if (state.tracks.some(t => t.id === command.track.id)) return state;
      return { ...state, tracks: [...state.tracks, { ...command.track }] };
    }
    case 'updateTrack': {
      const old = trackFor(state, command.trackId);
      if (!old) return state;
      const next = { ...old, ...command.patch };
      return same(old, next) ? state : { ...state, tracks: state.tracks.map(t => t.id === old.id ? next : t) };
    }
    case 'removeTrack': {
      if (!trackFor(state, command.trackId) || trackFor(state, command.trackId)?.locked || state.tracks.filter(t=>t.kind===trackFor(state,command.trackId)?.kind).length<=1 || state.clips.some(c => nestedTrackIds(c).includes(command.trackId))) return state;
      return { ...state, tracks: state.tracks.filter(t => t.id !== command.trackId) };
    }
    case 'addClip': {
      if (state.clips.some(c => c.id === command.clip.id)) return state;
      const track = command.clip.trackId ? trackFor(state, command.clip.trackId) : state.tracks.find(t => t.kind === command.clip.track);
      if (!track || track.locked || track.kind !== command.clip.track) return state;
      const clip = normalizeTimelineClip({ ...command.clip, trackId: track.id, startFrame: command.atFrame ?? command.clip.startFrame ?? state.playheadFrame }, state.fps, state.tracks);
      return { ...state, clips: [...state.clips, clip] };
    }
    case 'moveClip': {
      const c = state.clips.find(x => x.id === command.clipId);
      const target = command.trackId ? trackFor(state, command.trackId) : c && trackFor(state, c.trackId);
      if (!c || !target || !unlocked(state, c) || target.locked || target.kind !== c.track) return state;
      const members=groupMembers(state,c);
      if(members.some(x=>!unlocked(state,x))||(members.length>1&&target.id!==c.trackId))return state;
      const desired = command.snap === false ? frame(command.toFrame) : snapFrame(state, command.toFrame, c.id);
      const delta=Math.max(-Math.min(...members.map(x=>x.startFrame)),desired-c.startFrame);
      if (delta === 0 && target.id === c.trackId) return state;
      const ids=new Set(members.map(x=>x.id));
      return { ...state, clips: state.clips.map(x => ids.has(x.id) ? withClip(x, { startFrame:x.startFrame+delta, trackId:x.id===c.id?target.id:x.trackId }, state.fps) : x) };
    }
    case 'trimClip': {
      const c = state.clips.find(x => x.id === command.clipId);
      if (!c || !unlocked(state, c)) return state;
      const requested = command.snap === false ? frame(command.toFrame) : snapFrame(state, command.toFrame, c.id);
      let next = c;
      const staticClip=!c.compound&&(c.mediaKind==='image'||c.track==='text');
      if (command.edge === 'start') {
        const newStart = Math.min(end(c) - 1, Math.max(0, staticClip?0:c.startFrame - Math.floor(c.sourceInFrame / c.rate), requested));
        const delta = newStart - c.startFrame;
        const sourceInFrame=Math.max(0,c.sourceInFrame+Math.round(delta*c.rate)),durationFrames=c.durationFrames-delta,sourceOutFrame=sourceInFrame+Math.max(1,Math.round(durationFrames*c.rate));
        next = withClip(c, { startFrame: newStart, sourceInFrame, durationFrames, sourceOutFrame,sourceDurationFrames:Math.max(c.sourceDurationFrames,sourceOutFrame) }, state.fps);
      } else {
        const maxEnd = staticClip?Math.max(requested,c.startFrame+1):c.startFrame + Math.floor((c.sourceDurationFrames - c.sourceInFrame) / c.rate);
        const newEnd = Math.min(maxEnd, Math.max(c.startFrame + 1, requested));
        const durationFrames = newEnd - c.startFrame;
        const sourceOutFrame=c.sourceInFrame+Math.max(1,Math.round(durationFrames*c.rate));
        next = withClip(c, { durationFrames, sourceOutFrame,sourceDurationFrames:Math.max(c.sourceDurationFrames,sourceOutFrame) }, state.fps);
      }
      return same(c, next) ? state : { ...state, clips: state.clips.map(x => x.id === c.id ? next : x) };
    }
    case 'splitClip': {
      const c = state.clips.find(x => x.id === command.clipId);
      const at = frame(command.atFrame);
      if (!c || !unlocked(state, c) || at <= c.startFrame || at >= end(c) || state.clips.some(x => x.id === command.newClipId)) return state;
      const leftDuration = at - c.startFrame;
      const sourceCut = c.sourceInFrame + Math.round(leftDuration * c.rate);
      const left = withClip(c, { durationFrames: leftDuration, sourceOutFrame: sourceCut }, state.fps);
      const right = withClip(c, { id: command.newClipId, startFrame: at, durationFrames: end(c) - at, sourceInFrame: sourceCut, transitionIn: undefined }, state.fps);
      return { ...state, clips: state.clips.flatMap(x => x.id === c.id ? [left, right] : [x]) };
    }
    case 'deleteClip': {
      const c = state.clips.find(x => x.id === command.clipId);
      if(!c)return state;
      const members=groupMembers(state,c);
      if(members.some(x=>!unlocked(state,x)))return state;
      const ids=new Set(members.map(x=>x.id));
      return {...state,clips:state.clips.filter(x=>!ids.has(x.id))};
    }
    case 'groupClips': {
      if(!command.groupId.trim()||state.clips.some(c=>c.groupId===command.groupId))return state;
      const requested=[...new Set(command.clipIds)];
      const clips=requested.map(id=>state.clips.find(c=>c.id===id));
      if(clips.some(c=>!c))return state;
      const ids=new Set(clips.flatMap(c=>c?groupMembers(state,c).map(x=>x.id):[]));
      if(ids.size<2||state.clips.some(c=>ids.has(c.id)&&!unlocked(state,c)))return state;
      return {...state,clips:state.clips.map(c=>ids.has(c.id)?{...c,groupId:command.groupId}:c)};
    }
    case 'ungroupClips': {
      const c=state.clips.find(x=>x.id===command.clipId);
      if(!c?.groupId)return state;
      const members=groupMembers(state,c);
      if(members.some(x=>!unlocked(state,x)))return state;
      return {...state,clips:state.clips.map(x=>x.groupId===c.groupId?{...x,groupId:undefined}:x)};
    }
    case 'nestClips': {
      const ids=new Set(command.clipIds);
      const children=state.clips.filter(c=>ids.has(c.id));
      if(children.length!==ids.size||children.length<2||state.clips.some(c=>c.id===command.clipId)||children.some(c=>!unlocked(state,c)))return state;
      // Keep grouping atomic: never pull only part of a group into a compound.
      if(children.some(c=>groupMembers(state,c).some(x=>!ids.has(x.id))))return state;
      const first=Math.min(...children.map(c=>c.startFrame)),duration=Math.max(...children.map(end))-first;
      const target=children.find(c=>c.track==='video')??children[0];
      const compound=normalizeTimelineClip({id:command.clipId,title:command.title||'Compound clip',track:target.track,trackId:target.trackId,color:'#68558d',
        startFrame:first,durationFrames:duration,sourceDurationFrames:duration,sourceInFrame:0,rate:1,compound:{children:children.map(c=>withClip(c,{startFrame:c.startFrame-first,groupId:undefined},state.fps))}},state.fps,state.tracks);
      const insert=state.clips.findIndex(c=>ids.has(c.id));
      return {...state,clips:state.clips.flatMap((c,i)=>i===insert?[compound]:ids.has(c.id)?[]:[c])};
    }
    case 'unnestClip': {
      const clip=state.clips.find(c=>c.id===command.clipId);
      if(!clip?.compound||!unlocked(state,clip)||clip.groupId)return state;
      const expanded=expandCompound(clip,state.fps);
      if(expanded.some(c=>state.clips.some(x=>x.id===c.id&&x.id!==clip.id)))return state;
      return {...state,clips:state.clips.flatMap(c=>c.id===clip.id?expanded:[c])};
    }
    case 'rippleDelete': {
      const c = state.clips.find(x => x.id === command.clipId);
      if (!c || c.groupId || !unlocked(state, c)) return state;
      const affected = state.clips.filter(x => x.id !== c.id && x.startFrame >= end(c) && (command.scope === 'all' || x.trackId === c.trackId));
      if (affected.some(x => !unlocked(state, x)||!!x.groupId)) return state;
      const ids = new Set(affected.map(x => x.id));
      return {
        ...state,
        clips: state.clips.filter(x => x.id !== c.id).map(x => ids.has(x.id) ? withClip(x, { startFrame: x.startFrame - c.durationFrames }, state.fps) : x),
        markers: command.scope === 'all' ? state.markers.map(m => m.frame >= end(c) ? { ...m, frame: m.frame - c.durationFrames } : m) : state.markers,
      };
    }
    case 'addMarker': {
      if (state.markers.some(m => m.id === command.marker.id)) return state;
      return { ...state, markers: [...state.markers, { ...command.marker, frame: frame(command.marker.frame) }] };
    }
    case 'deleteMarker':
      return state.markers.some(m => m.id === command.markerId) ? { ...state, markers: state.markers.filter(m => m.id !== command.markerId) } : state;
    case 'registerMedia': {
      const media = state.media.some(m => m.id === command.media.id) ? state.media.map(m => m.id === command.media.id ? command.media : m) : [...state.media, command.media];
      return same(state.media, media) ? state : { ...state, media };
    }
    case 'replaceClips': return replaceClips(state, command.clips);
    case 'batch': {
      let next = state;
      for (const c of command.commands) {
        const updated = applyTimelineCommand(next, c);
        if (updated === next) return state; // atomic rollback on an invalid/no-op subcommand
        next = updated;
      }
      return next;
    }
  }
}

export const TIMELINE_HISTORY_LIMIT = 100;
export interface TimelineHistory { past: TimelineState[]; present: TimelineState; future: TimelineState[] }
export type TimelineHistoryAction =
  | { type: 'command'; command: TimelineCommand }
  | { type: 'legacyUpdate'; update: Clip[] | ((clips: Clip[]) => Clip[]) }
  | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; state: TimelineState };
export const createTimelineHistory = (state: TimelineState): TimelineHistory => ({ past: [], present: state, future: [] });
const viewCommand = (c: TimelineCommand) => c.type === 'seek' || c.type === 'setZoom';
const keepView = (doc: TimelineState, current: TimelineState) => ({ ...doc, playheadFrame: current.playheadFrame, zoom: current.zoom, media: current.media });

export function timelineHistoryReducer(history: TimelineHistory, action: TimelineHistoryAction): TimelineHistory {
  if (action.type === 'reset') return createTimelineHistory(action.state);
  if (action.type === 'undo') {
    if (!history.past.length) return history;
    return { past: history.past.slice(0, -1), present: keepView(history.past[history.past.length - 1], history.present), future: [history.present, ...history.future] };
  }
  if (action.type === 'redo') {
    if (!history.future.length) return history;
    return { past: [...history.past, history.present].slice(-TIMELINE_HISTORY_LIMIT), present: keepView(history.future[0], history.present), future: history.future.slice(1) };
  }
  const command = action.type === 'legacyUpdate' ? { type: 'replaceClips' as const, clips: typeof action.update === 'function' ? action.update(history.present.clips) : action.update } : action.command;
  const next = applyTimelineCommand(history.present, command);
  if (next === history.present) return history;
  if (viewCommand(command) || command.type === 'registerMedia') return { ...history, present: next };
  return { past: [...history.past, history.present].slice(-TIMELINE_HISTORY_LIMIT), present: next, future: [] };
}
