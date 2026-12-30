import { useEffect, useRef, useState } from 'react';

/**
 * Keyboard shortcuts for the ATLAS editor: the visible list plus the
 * registration helper that wires the keys up.
 *
 * Two ways to use it (pick ONE — registering twice makes Space toggle twice):
 *
 *   1. Panel only (list, no listeners):
 *        <ShortcutsPanel />
 *
 *   2. Panel + live keys — pass handlers and the panel registers them
 *      while mounted, unregistering on unmount:
 *        <ShortcutsPanel handlers={{
 *          onTogglePlay: () => setPlaying(p => !p),
 *          onSeekBy: (s) => setTime(t => clamp(t + s)),
 *          onSplit: splitAtPlayhead,
 *          onDeleteSelected: deleteSelected,
 *        }} />
 *
 *   3. Headless, from any component:
 *        useEditorShortcuts(handlers);
 *      or imperatively:
 *        const off = registerEditorShortcuts(handlers); … off();
 *
 * NOTE: App.tsx currently has its own inline keydown handler for these
 * same keys. Do not enable registration here until that handler is
 * removed/replaced, or every key will fire twice.
 */

export interface EditorShortcutHandlers {
  /** Space — play / pause toggle. */
  onTogglePlay?: () => void;
  /** Arrow keys — seek by a signed number of seconds (Shift = bigger step). */
  onSeekBy?: (seconds: number) => void;
  /** S — split the selected clip(s) at the playhead. */
  onSplit?: () => void;
  /** Delete / Backspace — delete the selected clip. */
  onDeleteSelected?: () => void;
}

export interface EditorShortcutOptions {
  /** Master switch; when false every key is ignored. Default true. */
  enabled?: boolean;
  /** Seconds per plain ← / → press. Default 1 (matches App.tsx). */
  seekStep?: number;
  /** Seconds per Shift+← / Shift+→ press. Default 5 (matches App.tsx). */
  shiftSeekStep?: number;
  /** Where to listen. Default window. */
  target?: Window | Document | HTMLElement;
}

export type EditorShortcutId =
  | 'toggle-play'
  | 'seek-back'
  | 'seek-forward'
  | 'seek-back-fast'
  | 'seek-forward-fast'
  | 'split'
  | 'delete-selected';

export interface EditorShortcutDef {
  id: EditorShortcutId;
  /** Key caps to render, e.g. ['Shift', '→']. */
  keys: string[];
  action: string;
  detail?: string;
}

/** The canonical list the panel renders. Keep in sync with the handler below. */
export const EDITOR_SHORTCUTS: EditorShortcutDef[] = [
  { id: 'toggle-play', keys: ['Space'], action: 'Play / pause' },
  { id: 'seek-back', keys: ['←'], action: 'Seek back', detail: '1 second' },
  { id: 'seek-forward', keys: ['→'], action: 'Seek forward', detail: '1 second' },
  { id: 'seek-back-fast', keys: ['Shift', '←'], action: 'Seek back (fast)', detail: '5 seconds' },
  { id: 'seek-forward-fast', keys: ['Shift', '→'], action: 'Seek forward (fast)', detail: '5 seconds' },
  { id: 'split', keys: ['S'], action: 'Split at playhead', detail: 'Selected clip' },
  { id: 'delete-selected', keys: ['Delete'], action: 'Delete selected', detail: 'or Backspace' },
];

const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.getAttribute('role') === 'textbox'
  );
};

/**
 * Register the editor shortcuts on `target` (default window).
 * Returns an unregister function.
 *
 * Guards: typing in a field/contentEditable is never hijacked;
 * Ctrl/Cmd/Alt combos are left alone (so Ctrl+S save, Ctrl+Z undo etc.
 * keep working); holding Space/S/Delete down does not auto-repeat,
 * while holding an arrow keeps scrubbing.
 */
export function registerEditorShortcuts(
  handlers: EditorShortcutHandlers,
  options: EditorShortcutOptions = {},
): () => void {
  const {
    enabled = true,
    seekStep = 1,
    shiftSeekStep = 5,
    target = typeof window !== 'undefined' ? window : undefined,
  } = options;
  if (!target) return () => {};

  const onKey = (e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;

    if (e.code === 'Space' || e.key === ' ') {
      if (!handlers.onTogglePlay) return;
      e.preventDefault(); // stop page scroll / focused-button activation
      if (!e.repeat) handlers.onTogglePlay();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (!handlers.onSeekBy) return;
      e.preventDefault();
      const step = e.shiftKey ? shiftSeekStep : seekStep;
      handlers.onSeekBy(e.key === 'ArrowRight' ? step : -step);
    } else if (e.key.toLowerCase() === 's') {
      if (!handlers.onSplit || e.repeat) return;
      e.preventDefault();
      handlers.onSplit();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!handlers.onDeleteSelected || e.repeat) return;
      e.preventDefault(); // Backspace must never navigate away
      handlers.onDeleteSelected();
    }
  };

  target.addEventListener('keydown', onKey as EventListener);
  return () => target.removeEventListener('keydown', onKey as EventListener);
}

/**
 * Hook form of registerEditorShortcuts. Handlers are read through a ref,
 * so inline closures stay fresh without re-registering the listener.
 */
export function useEditorShortcuts(
  handlers: EditorShortcutHandlers,
  options: EditorShortcutOptions = {},
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const { enabled = true, seekStep = 1, shiftSeekStep = 5, target } = options;

  useEffect(() => {
    if (!enabled) return;
    return registerEditorShortcuts(
      {
        onTogglePlay: () => handlersRef.current.onTogglePlay?.(),
        onSeekBy: (s) => handlersRef.current.onSeekBy?.(s),
        onSplit: () => handlersRef.current.onSplit?.(),
        onDeleteSelected: () => handlersRef.current.onDeleteSelected?.(),
      },
      { enabled, seekStep, shiftSeekStep, target },
    );
  }, [enabled, seekStep, shiftSeekStep, target]);
}

export interface ShortcutsPanelProps {
  /**
   * When provided, the panel registers these handlers while mounted
   * (and flashes the matching row as keys are pressed).
   * Omit for a display-only list.
   */
  handlers?: EditorShortcutHandlers;
  /** Disable registration without unmounting. Default true. */
  enabled?: boolean;
  seekStep?: number;
  shiftSeekStep?: number;
  title?: string;
  className?: string;
}

const KeyCap = ({ label }: { label: string }) => (
  <kbd
    className="inline-flex min-h-[22px] min-w-[22px] items-center justify-center rounded-[5px] border px-1.5 text-[11px] font-semibold leading-none"
    style={{
      background: 'var(--surface-raised)',
      borderColor: 'var(--border-default)',
      borderBottomWidth: 2,
      color: 'var(--text-primary)',
      fontFamily: 'var(--font-ui)',
    }}
  >
    {label}
  </kbd>
);

export default function ShortcutsPanel({
  handlers,
  enabled = true,
  seekStep = 1,
  shiftSeekStep = 5,
  title = 'Keyboard shortcuts',
  className = '',
}: ShortcutsPanelProps) {
  const [activeId, setActiveId] = useState<EditorShortcutId | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);

  const flash = (id: EditorShortcutId) => {
    setActiveId(id);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setActiveId(null), 700);
  };
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  // Wrap handlers so the pressed row lights up; registration only
  // happens when the caller actually passed handlers.
  useEditorShortcuts(
    handlers
      ? {
          onTogglePlay: handlers.onTogglePlay
            ? () => { flash('toggle-play'); handlers.onTogglePlay?.(); }
            : undefined,
          onSeekBy: handlers.onSeekBy
            ? (s) => {
                flash(
                  Math.abs(s) > seekStep
                    ? s > 0 ? 'seek-forward-fast' : 'seek-back-fast'
                    : s > 0 ? 'seek-forward' : 'seek-back',
                );
                handlers.onSeekBy?.(s);
              }
            : undefined,
          onSplit: handlers.onSplit
            ? () => { flash('split'); handlers.onSplit?.(); }
            : undefined,
          onDeleteSelected: handlers.onDeleteSelected
            ? () => { flash('delete-selected'); handlers.onDeleteSelected?.(); }
            : undefined,
        }
      : {},
    { enabled: enabled && !!handlers, seekStep, shiftSeekStep },
  );

  const rows = EDITOR_SHORTCUTS.map((s) =>
    s.id.startsWith('seek-')
      ? {
          ...s,
          detail: `${s.id.endsWith('-fast') ? shiftSeekStep : seekStep} second${
            (s.id.endsWith('-fast') ? shiftSeekStep : seekStep) === 1 ? '' : 's'
          }`,
        }
      : s,
  );

  return (
    <section aria-label={title} className={`card p-3 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="section-title">{title}</h2>
        {handlers && (
          <span
            className="text-[11px] font-medium"
            style={{ color: enabled ? 'var(--accent-ink)' : 'var(--text-muted)' }}
          >
            {enabled ? 'Active' : 'Paused'}
          </span>
        )}
      </div>

      <ul>
        {rows.map((s, i) => (
          <li
            key={s.id}
            className="flex items-center justify-between gap-3 rounded-[5px] px-1.5 py-[7px] transition-colors"
            style={{
              ...(activeId === s.id ? { background: 'var(--accent-soft)' } : null),
              ...(i > 0
                ? { borderTop: '1px solid var(--border-subtle)' }
                : null),
            }}
          >
            <span className="min-w-0">
              <span
                className="block truncate text-[12px] font-medium leading-4"
                style={{ color: 'var(--text-primary)' }}
              >
                {s.action}
              </span>
              {s.detail && (
                <span
                  className="block text-[11px] leading-4"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {s.detail}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {s.keys.map((k, i) => (
                <span key={k} className="flex items-center gap-1">
                  {i > 0 && (
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      +
                    </span>
                  )}
                  <KeyCap label={k} />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>

      <p className="muted mt-2 text-[11px] leading-4">
        Shortcuts pause while typing in a text field.
      </p>
    </section>
  );
}
