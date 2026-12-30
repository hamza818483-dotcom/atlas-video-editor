import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Clip } from '../types.ts';
import { createTimelineHistory, timelineHistoryReducer, type TimelineCommand } from './engine.ts';
import { saveTimelineProject } from './persistence.ts';
import type { TimelineState } from './schema.ts';

export function useTimelineEngine(initial: TimelineState) {
  const [history, dispatch] = useReducer(timelineHistoryReducer, initial, createTimelineHistory);
  const current = useRef(history.present); current.current = history.present;
  const command = useCallback((command: TimelineCommand) => dispatch({ type: 'command', command }), []);
  const setClips = useCallback((update: Clip[] | ((clips: Clip[]) => Clip[])) => dispatch({ type: 'legacyUpdate', update }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback((state: TimelineState) => dispatch({ type: 'reset', state }), []);
  const getState = useCallback(() => current.current, []);
  return { state: history.present, command, setClips, undo, redo, reset, getState, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}

export function useTimelineAutosave(projectId: string, state: TimelineState, enabled: boolean, onError?: (error: unknown) => void) {
  const errorRef = useRef(onError); errorRef.current = onError;
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => { void saveTimelineProject(projectId, state).catch(error => errorRef.current?.(error)); }, 500);
    return () => window.clearTimeout(timer);
  }, [projectId, state, enabled]);
}
