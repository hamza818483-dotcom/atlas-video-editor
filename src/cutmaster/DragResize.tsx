import { useCallback, useMemo, useRef, useState } from 'react';

/**
 * DragResize — mini 9:16 stage for placing overlay elements.
 *
 * Click an element to select it, drag to move, drag a handle to resize.
 * Each element can be hidden/shown from the layer list (or the Hide
 * button on the selection). The face-safe overlay marks the centre-top
 * area where the speaker's face sits, plus platform UI safe margins;
 * any visible element overlapping the face zone is flagged.
 *
 * Props:
 *   onAdd  called with the new element's label when one is added,
 *          e.g. so the parent can mirror it onto the timeline.
 */

export interface DragResizeProps {
  onAdd?: (t: string) => void;
}

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface StageEl {
  id: string;
  label: string;
  kind: 'text' | 'box' | 'logo';
  /** Percent of stage width / height. */
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  color: string;
}

interface DragState {
  mode: 'move' | 'resize';
  handle: Handle | null;
  id: string;
  startClientX: number;
  startClientY: number;
  stageW: number;
  stageH: number;
  orig: { x: number; y: number; w: number; h: number };
}

/** Face-safe zone, percent of stage: keep overlays out of this box. */
const FACE_ZONE = { x: 27, y: 11, w: 46, h: 32 };
/** Platform UI safe margins, percent of stage height / width. */
const SAFE = { top: 7, bottom: 17, side: 5 };

const MIN_W = 8;
const MIN_H = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const uid = () => Math.random().toString(36).slice(2, 9);
const round1 = (v: number) => Math.round(v * 10) / 10;

const HANDLES: { id: Handle; cursor: string; style: React.CSSProperties }[] = [
  { id: 'nw', cursor: 'nwse-resize', style: { left: -5, top: -5 } },
  { id: 'n', cursor: 'ns-resize', style: { left: 'calc(50% - 5px)', top: -5 } },
  { id: 'ne', cursor: 'nesw-resize', style: { right: -5, top: -5 } },
  { id: 'e', cursor: 'ew-resize', style: { right: -5, top: 'calc(50% - 5px)' } },
  { id: 'se', cursor: 'nwse-resize', style: { right: -5, bottom: -5 } },
  { id: 's', cursor: 'ns-resize', style: { left: 'calc(50% - 5px)', bottom: -5 } },
  { id: 'sw', cursor: 'nesw-resize', style: { left: -5, bottom: -5 } },
  { id: 'w', cursor: 'ew-resize', style: { left: -5, top: 'calc(50% - 5px)' } },
];

const PRESETS: { label: string; kind: StageEl['kind']; w: number; h: number; color: string }[] = [
  { label: 'Headline text', kind: 'text', w: 78, h: 9, color: '#FF8A50' },
  { label: 'Subtitle bar', kind: 'text', w: 84, h: 7, color: '#793CD5' },
  { label: 'Logo', kind: 'logo', w: 22, h: 6, color: '#2F9E6E' },
  { label: 'Info box', kind: 'box', w: 44, h: 14, color: '#3B82C4' },
];

const INITIAL: StageEl[] = [
  { id: uid(), label: 'Headline text', kind: 'text', x: 11, y: 4, w: 78, h: 9, visible: true, color: '#FF8A50' },
  { id: uid(), label: 'Logo', kind: 'logo', x: 74, y: 15, w: 22, h: 6, visible: true, color: '#2F9E6E' },
  { id: uid(), label: 'Info box', kind: 'box', x: 6, y: 56, w: 44, h: 14, visible: true, color: '#3B82C4' },
  { id: uid(), label: 'Subtitle bar', kind: 'text', x: 8, y: 76, w: 84, h: 7, visible: true, color: '#793CD5' },
];

function overlapsFace(el: StageEl): boolean {
  return (
    el.x < FACE_ZONE.x + FACE_ZONE.w &&
    el.x + el.w > FACE_ZONE.x &&
    el.y < FACE_ZONE.y + FACE_ZONE.h &&
    el.y + el.h > FACE_ZONE.y
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <line x1="3" y1="21" x2="21" y2="3" />}
    </svg>
  );
}

export default function DragResize({ onAdd }: DragResizeProps) {
  const [els, setEls] = useState<StageEl[]>(INITIAL);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL[0].id);
  const [showSafe, setShowSafe] = useState(true);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const selected = els.find((e) => e.id === selectedId) ?? null;
  const faceClashes = useMemo(() => els.filter((e) => e.visible && overlapsFace(e)), [els]);

  const patch = useCallback((id: string, p: Partial<StageEl>) => {
    setEls((prev) => prev.map((e) => (e.id === id ? { ...e, ...p } : e)));
  }, []);

  const beginDrag = (ev: React.PointerEvent<HTMLDivElement>, el: StageEl, handle: Handle | null) => {
    const stage = stageRef.current;
    if (!stage) return;
    ev.preventDefault();
    ev.stopPropagation();
    setSelectedId(el.id);
    const rect = stage.getBoundingClientRect();
    dragRef.current = {
      mode: handle ? 'resize' : 'move',
      handle,
      id: el.id,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      stageW: rect.width,
      stageH: rect.height,
      orig: { x: el.x, y: el.y, w: el.w, h: el.h },
    };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.stageW === 0 || d.stageH === 0) return;
    const dx = ((ev.clientX - d.startClientX) / d.stageW) * 100;
    const dy = ((ev.clientY - d.startClientY) / d.stageH) * 100;
    const o = d.orig;

    if (d.mode === 'move') {
      patch(d.id, {
        x: round1(clamp(o.x + dx, 0, 100 - o.w)),
        y: round1(clamp(o.y + dy, 0, 100 - o.h)),
      });
      return;
    }

    // Resize: move only the edges the handle owns, keeping the
    // opposite edge anchored and the box inside the stage.
    let { x, y, w, h } = o;
    const handle = d.handle as Handle;
    if (handle.includes('e')) w = clamp(o.w + dx, MIN_W, 100 - o.x);
    if (handle.includes('s')) h = clamp(o.h + dy, MIN_H, 100 - o.y);
    if (handle.includes('w')) {
      const nx = clamp(o.x + dx, 0, o.x + o.w - MIN_W);
      w = o.w + (o.x - nx);
      x = nx;
    }
    if (handle.includes('n')) {
      const ny = clamp(o.y + dy, 0, o.y + o.h - MIN_H);
      h = o.h + (o.y - ny);
      y = ny;
    }
    patch(d.id, { x: round1(x), y: round1(y), w: round1(w), h: round1(h) });
  };

  const endDrag = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (ev.currentTarget.hasPointerCapture(ev.pointerId)) {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    }
  };

  const addEl = (preset: (typeof PRESETS)[number]) => {
    const el: StageEl = {
      id: uid(),
      label: preset.label,
      kind: preset.kind,
      x: round1((100 - preset.w) / 2),
      y: 62,
      w: preset.w,
      h: preset.h,
      visible: true,
      color: preset.color,
    };
    setEls((prev) => [...prev, el]);
    setSelectedId(el.id);
    onAdd?.(preset.label);
  };

  const removeEl = (id: string) => {
    setEls((prev) => prev.filter((e) => e.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const onKeyDown = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (!selected) return;
    const step = ev.shiftKey ? 2 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[ev.key];
    if (m) {
      ev.preventDefault();
      patch(selected.id, {
        x: round1(clamp(selected.x + m[0], 0, 100 - selected.w)),
        y: round1(clamp(selected.y + m[1], 0, 100 - selected.h)),
      });
    } else if (ev.key.toLowerCase() === 'h') {
      patch(selected.id, { visible: !selected.visible });
    }
  };

  return (
    <div className="flex flex-wrap items-start gap-3">
      {/* Mini 9:16 stage */}
      <div
        ref={stageRef}
        role="application"
        aria-label="9:16 stage. Click an element, drag to move, drag a handle to resize."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={() => setSelectedId(null)}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="relative shrink-0 touch-none select-none overflow-hidden rounded-md border border-[var(--border)] bg-[#17181C]"
        style={{ width: 216, aspectRatio: '9 / 16' }}
      >
        {/* Speaker placeholder so the face zone reads in context */}
        <div
          aria-hidden="true"
          className="absolute rounded-full bg-[#2A2C33]"
          style={{
            left: `${FACE_ZONE.x + 6}%`,
            top: `${FACE_ZONE.y + 2}%`,
            width: `${FACE_ZONE.w - 12}%`,
            aspectRatio: '1 / 1.15',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute rounded-t-full bg-[#23252C]"
          style={{ left: '18%', top: '46%', width: '64%', height: '54%' }}
        />

        {showSafe && (
          <>
            {/* Platform UI safe margins */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute border border-dashed border-white/35"
              style={{
                left: `${SAFE.side}%`,
                right: `${SAFE.side}%`,
                top: `${SAFE.top}%`,
                bottom: `${SAFE.bottom}%`,
              }}
            />
            <span className="pointer-events-none absolute left-1 text-[9px] font-semibold uppercase tracking-wide text-white/60" style={{ top: 2 }}>
              UI safe
            </span>
            <span className="pointer-events-none absolute bottom-1 left-1 text-[9px] font-semibold uppercase tracking-wide text-white/60">
              Caption / buttons
            </span>
            {/* Face-safe zone */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-[40%] border-2 border-dashed border-[#FF5A5A]"
              style={{
                left: `${FACE_ZONE.x}%`,
                top: `${FACE_ZONE.y}%`,
                width: `${FACE_ZONE.w}%`,
                height: `${FACE_ZONE.h}%`,
                background:
                  'repeating-linear-gradient(45deg, rgba(255,90,90,0.14) 0 6px, rgba(255,90,90,0.04) 6px 12px)',
              }}
            />
            <span
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-sm bg-[#FF5A5A] px-1 py-px text-[9px] font-bold uppercase tracking-wide text-white"
              style={{ left: '50%', top: `calc(${FACE_ZONE.y}% - 8px)` }}
            >
              Face-safe zone
            </span>
          </>
        )}

        {els.map((el) => {
          if (!el.visible) return null;
          const isSel = el.id === selectedId;
          const clash = showSafe && overlapsFace(el);
          return (
            <div
              key={el.id}
              role="button"
              aria-label={`${el.label}${clash ? ', overlaps face-safe zone' : ''}`}
              onPointerDown={(ev) => beginDrag(ev, el, null)}
              className="absolute flex cursor-move items-center justify-center px-1 text-center"
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.w}%`,
                height: `${el.h}%`,
                background: `${el.color}33`,
                border: `1.5px solid ${clash ? '#FF5A5A' : el.color}`,
                borderRadius: el.kind === 'logo' ? 999 : 4,
                outline: isSel ? '2px solid var(--accent)' : 'none',
                outlineOffset: 1,
                zIndex: isSel ? 20 : 10,
              }}
            >
              <span className="pointer-events-none truncate text-[10px] font-semibold text-white" style={{ textShadow: '0 1px 2px rgba(0,0,0,.7)' }}>
                {el.label}
              </span>
              {isSel &&
                HANDLES.map((hd) => (
                  <div
                    key={hd.id}
                    aria-hidden="true"
                    onPointerDown={(ev) => beginDrag(ev, el, hd.id)}
                    className="absolute z-30 h-[10px] w-[10px] rounded-[2px] border border-[#17181C] bg-white"
                    style={{ ...hd.style, cursor: hd.cursor }}
                  />
                ))}
            </div>
          );
        })}
      </div>

      {/* Controls + layer list */}
      <div className="min-w-[200px] flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className="btn2" onClick={() => addEl(p)}>
              + {p.label}
            </button>
          ))}
          <button
            type="button"
            className="btn2"
            aria-pressed={showSafe}
            onClick={() => setShowSafe((s) => !s)}
          >
            {showSafe ? 'Hide safe zones' : 'Show safe zones'}
          </button>
        </div>

        <ul className="mt-2 divide-y divide-[var(--border)] rounded-md border border-[var(--border)] bg-[var(--surface)]">
          {els.length === 0 && <li className="px-2.5 py-2 text-[12px] text-[var(--muted)]">No elements. Add one above.</li>}
          {els.map((el) => {
            const clash = el.visible && overlapsFace(el);
            return (
              <li
                key={el.id}
                className={`flex items-center gap-2 px-2.5 py-1.5 ${el.id === selectedId ? 'bg-[var(--surface2)]' : ''}`}
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: el.color }} />
                <button
                  type="button"
                  className={`min-w-0 flex-1 truncate text-left text-[12px] font-medium ${el.visible ? '' : 'text-[var(--muted)] line-through'}`}
                  onClick={() => setSelectedId(el.id)}
                >
                  {el.label}
                </button>
                {clash && (
                  <span className="shrink-0 rounded-sm bg-[#FF5A5A]/15 px-1 py-px text-[10px] font-bold text-[#D93B3B]">
                    On face
                  </span>
                )}
                <span className="shrink-0 text-[10px] tabular-nums text-[var(--muted)]">
                  {Math.round(el.x)},{Math.round(el.y)} {Math.round(el.w)}x{Math.round(el.h)}
                </span>
                <button
                  type="button"
                  className="btn2 shrink-0 !h-6 !px-1.5"
                  aria-pressed={!el.visible}
                  aria-label={el.visible ? `Hide ${el.label}` : `Show ${el.label}`}
                  title={el.visible ? 'Hide' : 'Show'}
                  onClick={() => patch(el.id, { visible: !el.visible })}
                >
                  <EyeIcon off={!el.visible} />
                  <span className="text-[11px]">{el.visible ? 'Hide' : 'Show'}</span>
                </button>
                <button
                  type="button"
                  className="btn2 shrink-0 !h-6 !px-1.5 text-[11px]"
                  aria-label={`Remove ${el.label}`}
                  onClick={() => removeEl(el.id)}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">
          Click to select, drag to move, drag a handle to resize. Arrow keys nudge the
          selection (Shift = faster), H hides or shows it.
          {showSafe && faceClashes.length > 0 && (
            <span className="font-semibold text-[#D93B3B]">
              {' '}
              {faceClashes.length} element{faceClashes.length === 1 ? '' : 's'} overlapping the
              face-safe zone: {faceClashes.map((e) => e.label).join(', ')}.
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
