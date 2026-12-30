import { useEffect, useState } from 'react';
import type { Clip } from '../types';

export interface InspectorProps {
  selected: Clip | null;
  onDelete: () => void;
  missingMedia?:boolean;
  onRelink?:(file:File)=>void;
  onUpdate?: (patch:Partial<Clip>)=>void;
  onDuplicate: () => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div className="border-b border-border-subtle px-3 py-2">
      <h2 className="text-[13px] font-semibold text-ink-primary">
        Inspector
      </h2>
      <p className="mt-0.5 text-xs capitalize text-ink-muted">{subtitle}</p>
    </div>
  );
}

function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[92px_minmax(0,1fr)] items-center gap-2">
      <span className="label truncate">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function FineControl({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const set = (raw: string) => {
    const next = Number(raw);
    if (Number.isFinite(next)) onChange(clamp(next, min, max));
  };
  return (
    <div className="grid min-h-8 grid-cols-[92px_minmax(0,1fr)] items-center gap-2">
      <div className="min-w-0">
        <label htmlFor={id} className="label block truncate">
          {label}
        </label>
        <span className="text-[11px] tabular-nums text-ink-muted">
          {min}–{max}%
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2.5">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(event) => set(event.target.value)}
          className="atlas-range min-w-0 flex-1"
        />
        <div className="relative w-[64px] shrink-0">
          <input
            type="number"
            aria-label={`${label} percent`}
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(event) => set(event.target.value)}
            className="field text-right tabular-nums"
            style={{ paddingRight: 24 }}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-muted">
            %
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Inspector({ selected, onDelete, onDuplicate, onUpdate,missingMedia,onRelink }: InspectorProps) {
  const [opacity, setOpacity] = useState(100);
  const [scale, setScale] = useState(100);

  useEffect(() => {
    setOpacity(100);
    setScale(100);
  }, [selected?.id]);

  if (!selected) {
    return (
      <aside className="flex min-h-[180px] w-full flex-col bg-panel text-ink-primary">
        <Header subtitle="Clip properties" />
        <div className="flex flex-1 items-center justify-center px-6 py-10 text-center">
          <div>
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-raised text-ink-muted">
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"
                />
              </svg>
            </div>
            <p className="text-sm font-medium text-ink-secondary">No clip selected</p>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              Select a clip on the timeline to view and adjust its properties.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const seconds = (value: number) => `${value.toFixed(2)}s`;
  const details: Array<[string, string]> = [
    ...(selected.src ? [['Source', selected.src] as [string, string]] : []),
    ...(selected.text ? [['Text', selected.text] as [string, string]] : []),
    ...(selected.hero ? [['Hero', selected.hero] as [string, string]] : []),
  ];

  return (
    <aside className="flex w-full min-w-0 flex-col bg-panel text-ink-primary">
      <Header subtitle={`${selected.track} clip`} />

      <div className="space-y-3 px-3 py-3">
        {missingMedia&&<label className="block rounded border border-amber-500 p-2 text-xs">Media missing — relink original file<input aria-label="Relink media" type="file" className="mt-2 w-full" accept={selected.mediaKind==='image'?'image/*':selected.mediaKind==='audio'?'audio/*':'video/*'} onChange={e=>{const f=e.target.files?.[0];if(f)onRelink?.(f);e.target.value=''}}/></label>}

        <section>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 h-8 w-8 shrink-0 rounded-md border border-black/10 dark:border-white/15"
              style={{ backgroundColor: selected.color }}
            />
            <div className="min-w-0 flex-1">
              <h3
                className="truncate text-sm font-semibold text-ink-primary"
                title={selected.title}
              >
                {selected.title}
              </h3>
              <p
                className="mt-0.5 truncate text-xs tabular-nums text-ink-muted"
                title={selected.id}
              >
                {selected.id}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-1">
            <PropertyRow label="Start"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.start)}</span></PropertyRow>
            <PropertyRow label="Duration"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.duration)}</span></PropertyRow>
            <PropertyRow label="End"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.start + selected.duration)}</span></PropertyRow>
            <PropertyRow label="Track"><input className="field capitalize" value={selected.track} readOnly /></PropertyRow>
            <PropertyRow label="Color"><input className="field tabular-nums" value={selected.color} readOnly /></PropertyRow>
            {details.map(([label, value]) => (
              <PropertyRow key={label} label={label}>
                <p className="field whitespace-pre-wrap break-words leading-5">{value}</p>
              </PropertyRow>
            ))}
          </div>
        </section>

        {(selected.src||selected.mediaKey)&&selected.mediaKind!=='image'&&<section className="space-y-2 border-t border-border-subtle pt-3">
          <h3 className="label">Playback</h3>
          <PropertyRow label="Source in"><span>{seconds(selected.sourceOffset??0)}</span></PropertyRow>
          <PropertyRow label="Speed"><select aria-label="Clip speed" className="field" value={selected.rate??1} onChange={e=>onUpdate?.({rate:Number(e.target.value)})}>{[.25,.5,.75,1,1.25,1.5,2,3,4].map(v=><option key={v} value={v}>{v}×</option>)}</select></PropertyRow>
          <PropertyRow label="Volume"><input aria-label="Clip volume" type="number" className="field" min={0} max={100} value={Math.round((selected.volume??1)*100)} onChange={e=>onUpdate?.({volume:Math.max(0,Math.min(1,Number(e.target.value)/100))})}/></PropertyRow>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selected.muted} onChange={e=>onUpdate?.({muted:e.target.checked})}/>Mute clip</label>
        </section>}
        <section className="space-y-3 border-t border-border-subtle pt-3">
          <div className="flex items-center justify-between">
            <h3 className="label">Transform</h3>
            <button
              type="button"
              onClick={() => {
                setOpacity(100);
                setScale(100);
              }}
              disabled={opacity === 100 && scale === 100}
              className="text-xs font-medium text-gray-500 transition hover:text-gray-900 disabled:cursor-default disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Reset
            </button>
          </div>

          <FineControl
            id="inspector-opacity"
            label="Opacity"
            value={opacity}
            min={0}
            max={100}
            onChange={setOpacity}
          />
          <FineControl
            id="inspector-scale"
            label="Scale"
            value={scale}
            min={10}
            max={200}
            onChange={setScale}
          />
        </section>

        <section className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3">
          <button type="button" onClick={onDuplicate} className="btn2">
            Duplicate
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="btn2 text-red-700 dark:text-[#F06A70]"
          >
            Delete
          </button>
        </section>
      </div>
    </aside>
  );
}
