import {normalizeTextStyle,normalizeTextMotion} from '../lib/textMotion.ts';
import {normalizeAudioStyle} from '../lib/audioStyle.ts';
import type { Clip, TrackKind } from '../types.ts';

export const TIMELINE_SCHEMA_VERSION = 2 as const;
export const DEFAULT_FPS = 30;
export const DEFAULT_ZOOM = 56;

export interface TimelineTrack {
  id: string;
  kind: TrackKind;
  name: string;
  locked: boolean;
  muted: boolean;
  hidden: boolean;
  solo?: boolean;
}

export interface TimelineMarker {
  id: string;
  frame: number;
  label: string;
  color?: string;
}

export interface TimelineMedia {
  id: string;
  name: string;
  mime: string;
  size: number;
  lastModified: number;
  durationFrames?: number;
}

export type TimelineClip = Clip & {
  trackId: string;
  startFrame: number;
  durationFrames: number;
  sourceInFrame: number;
  sourceOutFrame: number;
  sourceDurationFrames: number;
  rate: number;
};

export interface TimelineState {
  schemaVersion: typeof TIMELINE_SCHEMA_VERSION;
  fps: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  markers: TimelineMarker[];
  playheadFrame: number;
  zoom: number;
  media: TimelineMedia[];
}

const KINDS: TrackKind[] = ['video', 'audio', 'text', 'stock', 'graphic', 'effect', 'adjustment'];
const isRecord = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const integer = (v: unknown, fallback: number) => Math.round(finite(v, fallback));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const string = (v: unknown, fallback: string) => typeof v === 'string' && v.trim() ? v : fallback;

export function secondsToFrame(seconds: number, fps: number): number {
  return Math.max(0, Math.round(finite(seconds, 0) * fps));
}
export function frameToSeconds(frame: number, fps: number): number {
  return Math.max(0, Math.round(frame)) / fps;
}
export function defaultTrackId(kind: TrackKind): string { return 'track-' + kind + '-1'; }

export function defaultTracks(): TimelineTrack[] {
  return KINDS.map(kind => ({
    id: defaultTrackId(kind), kind,
    name: kind.charAt(0).toUpperCase() + kind.slice(1),
    locked: false, muted: false, hidden: false,
  }));
}

function normalizeTrack(raw: unknown, index: number): TimelineTrack | null {
  if (!isRecord(raw)) return null;
  const kind = KINDS.includes(raw.kind) ? raw.kind as TrackKind : null;
  if (!kind) return null;
  return {
    id: string(raw.id, 'track-' + kind + '-' + (index + 1)),
    kind,
    name: string(raw.name, kind.charAt(0).toUpperCase() + kind.slice(1)),
    locked: raw.locked === true, muted: raw.muted === true, hidden: raw.hidden === true, solo: raw.solo === true,
  };
}

export function normalizeTimelineClip(raw: unknown, fps: number, tracks: TimelineTrack[], previous?: TimelineClip, depth=0): TimelineClip {
  const r = isRecord(raw) ? raw : {};
  const track = KINDS.includes(r.track) ? r.track as TrackKind : previous?.track ?? 'stock';
  const fallbackTrack = tracks.find(t => t.kind === track)?.id ?? defaultTrackId(track);
  const trackId = tracks.some(t => t.id === r.trackId && t.kind === track) ? r.trackId as string : tracks.some(t=>t.id===previous?.trackId&&t.kind===track)?previous!.trackId:fallbackTrack;
  const startChanged = previous && typeof r.start === 'number' && r.start !== previous.start && r.startFrame === previous.startFrame;
  const durationChanged = previous && typeof r.duration === 'number' && r.duration !== previous.duration && r.durationFrames === previous.durationFrames;
  const offsetChanged = previous && typeof r.sourceOffset === 'number' && r.sourceOffset !== previous.sourceOffset && r.sourceInFrame === previous.sourceInFrame;
  const rate = clamp(finite(r.rate, previous?.rate ?? 1), 0.25, 4);
  const startFrame = Math.max(0, integer(startChanged ? secondsToFrame(r.start, fps) : r.startFrame, secondsToFrame(r.start, fps)));
  const sourceInFrame = Math.max(0, integer(offsetChanged ? secondsToFrame(r.sourceOffset, fps) : r.sourceInFrame, secondsToFrame(r.sourceOffset ?? previous?.sourceOffset ?? 0, fps)));
  let durationFrames = Math.max(1, integer(durationChanged ? secondsToFrame(r.duration, fps) : r.durationFrames, secondsToFrame(r.duration ?? 4, fps)));
  if (!Number.isFinite(r.durationFrames) && !Number.isFinite(r.duration) && Number.isFinite(r.sourceOutFrame)) durationFrames = Math.max(1, Math.round((r.sourceOutFrame - sourceInFrame) / rate));
  let sourceOutFrame = sourceInFrame + Math.max(1, Math.round(durationFrames * rate));
  let sourceDurationFrames = Math.max(sourceOutFrame, integer(r.sourceDurationFrames, secondsToFrame(r.sourceDuration ?? previous?.sourceDuration ?? frameToSeconds(sourceOutFrame, fps), fps)));
  if (sourceOutFrame > sourceDurationFrames) { sourceOutFrame = sourceDurationFrames; durationFrames = Math.max(1, Math.floor((sourceOutFrame - sourceInFrame) / rate)); }
  return {
    ...(r as Partial<Clip>), renderTrackIds:undefined,
    ...(r.textStyle?{textStyle:normalizeTextStyle(r.textStyle)}:{}),
    ...(r.textMotion?{textMotion:normalizeTextMotion(r.textMotion)}:{}),
    ...(r.audioStyle?{audioStyle:normalizeAudioStyle(r.audioStyle)}:{}),
    id: string(r.id, 'clip-' + Math.random().toString(36).slice(2)),
    track, trackId, title: string(r.title, 'Clip'),
    startFrame, durationFrames, sourceInFrame, sourceOutFrame, sourceDurationFrames, rate,
    ...(r.compound&&depth<8&&Array.isArray(r.compound.children)?{compound:{children:r.compound.children.map((child:unknown)=>normalizeTimelineClip(child,fps,tracks,undefined,depth+1))}}:{compound:undefined}),
    start: frameToSeconds(startFrame, fps), duration: frameToSeconds(durationFrames, fps),
    sourceOffset: frameToSeconds(sourceInFrame, fps), sourceDuration: frameToSeconds(sourceDurationFrames, fps),
    color: string(r.color, track === 'audio' ? '#3A4A66' : track === 'text' ? '#7A4E38' : track === 'video' ? '#3E4A5A' : track === 'graphic' ? '#5A4A3A' : '#3F5A4C'),
  };
}
/** Migrates legacy Clip[] / Project.timeline data to the current frame-based schema. */
export function migrateTimeline(input: unknown): TimelineState {
  const raw = Array.isArray(input) ? { clips: input } : isRecord(input) ? input : {};
  const version = integer(raw.schemaVersion, 1);
  if (version > TIMELINE_SCHEMA_VERSION) throw new Error('Timeline schema is newer than this editor supports');
  const fps = clamp(integer(raw.fps, DEFAULT_FPS), 1, 240);
  const suppliedTracks = Array.isArray(raw.tracks) ? raw.tracks.map(normalizeTrack).filter((t): t is TimelineTrack => !!t) : [];
  const tracks = [...new Map(suppliedTracks.map(t=>[t.id,t])).values()];
  for(const defaultTrack of defaultTracks()) if(!tracks.some(t=>t.kind===defaultTrack.kind)) tracks.push(defaultTrack);
  const clips = (Array.isArray(raw.clips) ? raw.clips : []).map((c: unknown) => normalizeTimelineClip(c, fps, tracks));
  const markers = (Array.isArray(raw.markers) ? raw.markers : []).filter(isRecord).map((m: Record<string, any>, i: number) => ({
    id: string(m.id, 'marker-' + (i + 1)), frame: Math.max(0, integer(m.frame, 0)),
    label: typeof m.label === 'string' ? m.label : '',
    ...(typeof m.color === 'string' ? { color: m.color } : {}),
  }));
  const media = (Array.isArray(raw.media) ? raw.media : []).filter(isRecord).map((m: Record<string, any>, i: number) => ({
    id: string(m.id, 'media-' + (i + 1)), name: string(m.name, 'Media'), mime: typeof m.mime === 'string' ? m.mime : '',
    size: Math.max(0, integer(m.size, 0)), lastModified: Math.max(0, integer(m.lastModified, 0)),
    ...(Number.isFinite(m.durationFrames) ? { durationFrames: Math.max(1, integer(m.durationFrames, 1)) } : {}),
  }));
  return {
    schemaVersion: TIMELINE_SCHEMA_VERSION, fps, tracks, clips, markers,
    playheadFrame: Math.max(0, integer(raw.playheadFrame, 0)),
    zoom: clamp(finite(raw.zoom, DEFAULT_ZOOM), 16, 320), media,
  };
}

export function makeTimelineId(prefix: string): string {
  return prefix + '-' + (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
}
