import { useMemo, useRef, useState } from 'react';
import type { Clip, TrackKind } from '../types';

interface TimelineProps {
  clips: Clip[];
  setClips: React.Dispatch<React.SetStateAction<Clip[]>>;
  time: number;
  setTime: React.Dispatch<React.SetStateAction<number>>;
  duration: number;
}

const TRACKS: { kind: TrackKind; label: string }[] = [
  { kind: 'video', label: 'Video' },
  { kind: 'audio', label: 'Audio' },
  { kind: 'text', label: 'Text' },
  { kind: 'stock', label: 'Stock' },
  { kind: 'graphic', label: 'Graphic' },
];

const LABEL_W = "var(--track-header-width)";
const MIN_CLIP = 0.2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v * 10) / 10;

function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

interface DragState {
  id: string;
  mode: 'move' | 'trim';
  startX: number;
  origStart: number;
  origDuration: number;
}

export default function Timeline({ clips, setClips, time, setTime, duration }: TimelineProps) {
  const [pxPerSec, setPxPerSec] = useState(56);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const total = useMemo(() => {
    const clipEnd = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    return Math.max(duration, clipEnd, 10);
  }, [clips, duration]);

  const width = Math.ceil(total * pxPerSec);
  const selected = clips.find((c) => c.id === selectedId) ?? null;
  const canSplit = clips.some(
    (c) => time > c.start + 0.05 && time < c.start + c.duration - 0.05,
  );

  const tickStep = pxPerSec >= 90 ? 1 : pxPerSec >= 45 ? 2 : 5;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = 0; t <= total; t += tickStep) out.push(t);
    return out;
  }, [total, tickStep]);

  function startDrag(e: React.PointerEvent, clip: Clip, mode: 'move' | 'trim') {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(clip.id);
    dragRef.current = {
      id: clip.id,
      mode,
      startX: e.clientX,
      origStart: clip.start,
      origDuration: clip.duration,
    };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dt = (ev.clientX - d.startX) / pxPerSec;
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== d.id) return c;
          if (d.mode === 'move') {
            return { ...c, start: snap(clamp(d.origStart + dt, 0, Math.max(0, total - c.duration))) };
          }
          return { ...c, duration: snap(clamp(d.origDuration + dt, MIN_CLIP, total - c.start)) };
        }),
      );
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function seekFromEvent(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setTime(snap(clamp((e.clientX - rect.left) / pxPerSec, 0, total)));
  }

  function splitAtPlayhead() {
    const crossing = (c: Clip) => time > c.start + 0.05 && time < c.start + c.duration - 0.05;
    const targetIds = new Set(
      (selected && crossing(selected) ? [selected] : clips.filter(crossing)).map((c) => c.id),
    );
    if (targetIds.size === 0) return;
    setClips((prev) =>
      prev.flatMap((c) => {
        if (!targetIds.has(c.id)) return [c];
        const left: Clip = { ...c, duration: snap(time - c.start) };
        const right: Clip = {
          ...c,
          id: `${c.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          start: snap(time),
          duration: snap(c.start + c.duration - time),
        };
        return [left, right];
      }),
    );
  }

  function deleteSelected() {
    if (!selectedId) return;
    setClips((prev) => prev.filter((c) => c.id !== selectedId));
    setSelectedId(null);
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col bg-timeline text-ink-primary">
      {/* Toolbar */}
      <div className="timeline-toolbar flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-toolbar px-2 py-1">
        <span className="text-[13px] font-semibold text-ink-primary">Timeline</span>
        <span className="timecode whitespace-nowrap rounded-sm bg-surface-raised px-2 py-0.5 text-ink-secondary">
          {fmt(time)} / {fmt(total)}
        </span>
        <button
          type="button"
          onClick={splitAtPlayhead}
          disabled={!canSplit}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
          title="Split clip(s) at the playhead"
        >
          Split at playhead
        </button>
        <button
          type="button"
          onClick={deleteSelected}
          disabled={!selected}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
        >
          Delete selected
        </button>
        {selected && (
          <span className="max-w-56 truncate text-xs text-ink-secondary">
            {selected.title} · {fmt(selected.start)} · {selected.duration.toFixed(1)}s
          </span>
        )}
        <label className="ml-auto flex items-center gap-2 text-xs text-ink-secondary">
          Zoom
          <input
            type="range"
            min={16}
            max={160}
            step={4}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="atlas-range w-24 sm:w-32"
            aria-label="Timeline zoom"
          />
        </label>
      </div>

      {/* Scrollable tracks */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-timeline">
        <div className="relative" style={{ width: `calc(${LABEL_W} + ${width}px)` }}>
          {/* Ruler */}
          <div className="sticky top-0 z-[45] flex bg-toolbar">
            <div
              className="sticky left-0 z-[50] shrink-0 border-b border-r border-border-default bg-toolbar"
              style={{ width: LABEL_W }}
            />
            <div
              className="relative h-7 shrink-0 cursor-pointer select-none border-b border-border-default bg-toolbar"
              style={{ width }}
              onPointerDown={seekFromEvent}
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(time)}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 w-px bg-accent" style={{ left: time * pxPerSec }}>
                <div className="absolute left-[-5px] top-0 h-[10px] w-3 bg-accent [clip-path:polygon(0_0,100%_0,100%_55%,50%_100%,0_55%)]" />
              </div>
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute bottom-0 h-2 border-l border-border-strong"
                  style={{ left: t * pxPerSec }}
                >
                  <span className="absolute bottom-2 left-1 whitespace-nowrap font-time text-[10px] text-ink-muted">
                    {fmt(t)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Track rows */}
          {TRACKS.map(({ kind, label }) => (
            <div key={kind} className="atlas-track-row flex" data-track={kind}>
              <div
                className="atlas-track-header sticky left-0 z-[41] flex shrink-0 items-center border-b border-r border-border-subtle bg-toolbar px-3 text-[12px] font-medium text-ink-secondary"
                style={{ width: LABEL_W }}
              >
                {label}
              </div>
              <div
                className="atlas-track-body relative shrink-0 border-b border-border-subtle"
                style={{ width }}
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    setSelectedId(null);
                    seekFromEvent(e);
                  }
                }}
              >
                {/* Second gridlines */}
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="pointer-events-none absolute top-0 h-full border-l border-border-subtle"
                    style={{ left: t * pxPerSec }}
                  />
                ))}
                {clips
                  .filter((c) => c.track === kind)
                  .map((clip) => {
                    const isSelected = clip.id === selectedId;
                    return (
                      <div
                        key={clip.id}
                        data-clip-id={clip.id}
                        data-kind={clip.track}
                        onPointerDown={(e) => startDrag(e, clip, 'move')}
                        onClick={() => setSelectedId(clip.id)}
                        className={`atlas-timeline-clip absolute inset-y-[3px] flex cursor-grab touch-none select-none items-center gap-1 overflow-hidden rounded-clip border px-1.5 active:cursor-grabbing ${
                          isSelected
                            ? 'z-[2] border-accent ring-1 ring-inset ring-accent'
                            : 'border-transparent hover:border-white/50'
                        }`}
                        style={{
                          left: clip.start * pxPerSec,
                          width: Math.max(14, clip.duration * pxPerSec),
                        }}
                        title={`${clip.title} — drag to move, drag right edge to trim`}
                      >
                        <span aria-hidden="true" className="pointer-events-none h-2 w-2 shrink-0 rounded-[2px] ring-1 ring-white/35" style={{ backgroundColor: clip.color }} />
                        <span className="pointer-events-none min-w-0 truncate text-[11px] font-medium text-[#F1F3F7]">
                          {clip.title}
                        </span>
                        <span className="pointer-events-none shrink-0 pr-2 font-time text-[10px] text-white/85">
                          {clip.duration.toFixed(1)}s
                        </span>
                        {/* Trim handle (right edge) */}
                        <div
                          onPointerDown={(e) => startDrag(e, clip, 'trim')}
                          className="absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none border-l border-white/20 bg-black/15 hover:bg-black/30"
                          title="Drag to trim"
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}

          {/* Playhead */}
          <div
            className="pointer-events-none absolute inset-y-0 z-40 w-px bg-accent"
            style={{ left: `calc(${LABEL_W} + ${time * pxPerSec}px)` }}
          >
          </div>
        </div>
      </div>
    </section>
  );
}
