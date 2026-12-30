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

const LABEL_W = 88;
const TRACK_COLORS: Record<TrackKind,string> = {video:'#3E4A5A',stock:'#3F5A4C',graphic:'#5A4A3A',text:'#7A4E38',audio:'#3A4A66'};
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
    <section className="flex h-full min-h-0 flex-col border-t border-neutral-200 bg-white text-neutral-800 dark:border-[#26282E] dark:bg-[#14161A] dark:text-neutral-200">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-3 py-2 dark:border-[#26282E]">
        <span className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">Timeline</span>
        <span className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-xs text-neutral-700">
          {fmt(time)} / {fmt(total)}
        </span>
        <button
          type="button"
          onClick={splitAtPlayhead}
          disabled={!canSplit}
          className="h-8 rounded-md border border-neutral-300 bg-white px-2.5 text-xs dark:border-[#26282E] dark:bg-[#181A1F] dark:text-neutral-200 dark:hover:bg-[#20222A] font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
          title="Split clip(s) at the playhead"
        >
          Split at playhead
        </button>
        <button
          type="button"
          onClick={deleteSelected}
          disabled={!selected}
          className="h-8 rounded-md border border-neutral-300 bg-white px-2.5 text-xs dark:border-[#26282E] dark:bg-[#181A1F] dark:text-neutral-200 dark:hover:bg-[#20222A] font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Delete selected
        </button>
        {selected && (
          <span className="max-w-56 truncate text-xs text-neutral-500">
            {selected.title} · {fmt(selected.start)} · {selected.duration.toFixed(1)}s
          </span>
        )}
        <label className="ml-auto flex items-center gap-2 text-xs text-neutral-500">
          Zoom
          <input
            type="range"
            min={16}
            max={160}
            step={4}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-32 accent-[#FF8A50]"
            aria-label="Timeline zoom"
          />
        </label>
      </div>

      {/* Scrollable tracks */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-neutral-50 dark:bg-[#101114]">
        <div className="relative" style={{ width: LABEL_W + width }}>
          {/* Ruler */}
          <div className="sticky top-0 z-20 flex bg-white dark:bg-[#14161A]">
            <div
              className="sticky left-0 z-30 shrink-0 border-r border-b border-neutral-200 bg-white dark:border-[#26282E] dark:bg-[#14161A]"
              style={{ width: LABEL_W }}
            />
            <div
              className="relative h-7 shrink-0 cursor-pointer border-b border-neutral-200 select-none dark:border-[#26282E]"
              style={{ width }}
              onPointerDown={seekFromEvent}
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(time)}
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 h-full border-l border-neutral-200 dark:border-[#26282E]"
                  style={{ left: t * pxPerSec }}
                >
                  <span className="absolute top-1 left-1 text-[10px] whitespace-nowrap text-neutral-400">
                    {fmt(t)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Track rows */}
          {TRACKS.map(({ kind, label }) => (
            <div key={kind} className="flex">
              <div
                className="sticky left-0 z-10 flex h-12 shrink-0 items-center border-r border-b border-neutral-200 bg-white dark:border-[#26282E] dark:bg-[#14161A] px-3 text-xs font-medium text-neutral-600"
                style={{ width: LABEL_W }}
              >
                {label}
              </div>
              <div
                className="relative h-12 shrink-0 border-b border-neutral-200 bg-white dark:border-[#26282E] dark:bg-[#14161A]"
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
                    className="pointer-events-none absolute top-0 h-full border-l border-neutral-100 dark:border-[#1B1D22]"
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
                        onPointerDown={(e) => startDrag(e, clip, 'move')}
                        onClick={() => setSelectedId(clip.id)}
                        className={`absolute top-1 flex h-10 cursor-grab touch-none items-center overflow-hidden rounded-md border px-2 select-none active:cursor-grabbing ${
                          isSelected
                            ? 'border-[#FF8A50] ring-1 ring-[#FF8A50]'
                            : 'border-black/25 hover:border-white/40'
                        }`}
                        style={{
                          left: clip.start * pxPerSec,
                          width: Math.max(14, clip.duration * pxPerSec),
                          backgroundColor: TRACK_COLORS[clip.track] || clip.color || '#3E4A5A',
                        }}
                        title={`${clip.title} — drag to move, drag right edge to trim`}
                      >
                        <span className="pointer-events-none truncate text-[11px] font-medium text-white/90">
                          {clip.title}
                        </span>
                        <span className="pointer-events-none ml-1 shrink-0 text-[10px] text-white/55">
                          {clip.duration.toFixed(1)}s
                        </span>
                        {/* Trim handle (right edge) */}
                        <div
                          onPointerDown={(e) => startDrag(e, clip, 'trim')}
                          className="absolute top-0 right-0 h-full w-2.5 cursor-ew-resize touch-none bg-black/25 hover:bg-black/40"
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
            className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[#FF8A50]"
            style={{ left: LABEL_W + time * pxPerSec }}
          >
            <div className="absolute top-0 -left-[5px] h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-[#FF8A50]" />
          </div>
        </div>
      </div>
    </section>
  );
}
