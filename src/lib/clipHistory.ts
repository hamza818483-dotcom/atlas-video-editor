import type { Clip } from '../types';

export const CLIP_HISTORY_LIMIT = 100;
export const MIN_SPLIT_DURATION = 0.2;

export interface ClipHistory {
  past: Clip[][];
  present: Clip[];
  future: Clip[][];
}

export type ClipHistoryAction =
  | { type: 'edit'; update: Clip[] | ((clips: Clip[]) => Clip[]) }
  | { type: 'reset'; clips: Clip[] }
  | { type: 'undo' }
  | { type: 'redo' };

export function createClipHistory(clips: Clip[]): ClipHistory {
  return { past: [], present: clips, future: [] };
}

// Changes are immutable. A no-op must preserve the redo stack.
function sameClips(left: Clip[], right: Clip[]) {
  return left === right || (left.length === right.length && left.every((clip, index) => {
    const other = right[index];
    return clip === other || (Object.keys(clip).length === Object.keys(other).length &&
      (Object.keys(clip) as (keyof Clip)[]).every(key => clip[key] === other[key]));
  }));
}

export function clipHistoryReducer(state: ClipHistory, action: ClipHistoryAction): ClipHistory {
  switch (action.type) {
    case 'reset': return createClipHistory(action.clips);
    case 'edit': {
      const next = typeof action.update === 'function' ? action.update(state.present) : action.update;
      if (sameClips(state.present, next)) return state;
      return { past: [...state.past, state.present].slice(-CLIP_HISTORY_LIMIT), present: next, future: [] };
    }
    case 'undo': {
      if (!state.past.length) return state;
      return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future] };
    }
    case 'redo': {
      if (!state.future.length) return state;
      return { past: [...state.past, state.present].slice(-CLIP_HISTORY_LIMIT), present: state.future[0], future: state.future.slice(1) };
    }
  }
}

export function splitTargets(clips: Clip[], time: number, selectedId: string | null): Clip[] {
  if (!Number.isFinite(time)) return [];
  const crossing = (clip: Clip) => time - clip.start >= MIN_SPLIT_DURATION - 1e-9 &&
    clip.start + clip.duration - time >= MIN_SPLIT_DURATION - 1e-9;
  return clips.filter(clip => (!selectedId || clip.id === selectedId) && crossing(clip));
}

export function splitClips(clips: Clip[], time: number, selectedId: string | null, nextId: () => string): Clip[] {
  const targets = new Set(splitTargets(clips, time, selectedId).map(clip => clip.id));
  if (!targets.size) return clips;
  return clips.flatMap(clip => targets.has(clip.id) ? [
    { ...clip, duration: time - clip.start },
    { ...clip, id: nextId(), ...(clip.transitionIn?{transitionIn:undefined}:{}), start: time, duration: clip.start + clip.duration - time, ...(clip.src || clip.mediaKey || clip.sourceOffset !== undefined ? {sourceOffset:(clip.sourceOffset??0)+(time-clip.start)*(clip.rate??1)}:{}) },
  ] : [clip]);
}
