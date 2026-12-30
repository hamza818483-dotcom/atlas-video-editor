import { useEffect, useState } from 'react';
import { PRESETS as ALL_PRESETS, BEAT_DEFAULT, type Preset } from '../presets/presets';
export interface PresetsPanelProps {
  preset: string;
  setPreset: (preset: string) => void;
  onApply?: (preset: Preset) => void;
}

interface PresetOption {
  id: string;
  name: string;
  tagline: string;
  description: string;
  details: string[];
  /** Tailwind classes for the small preview swatch. */
  previewClassName: string;
  /** Optional inner preview treatment, e.g. a split hero / stock frame. */
  previewInnerClassName?: string;
}

/**
 * Presets are kept fully separate from one another. Selecting one only
 * changes the active preset value: it does not lock a template, layout,
 * subtitle style, or any other setting. A template is only ever locked
 * with the user's explicit permission.
 */
const SWATCH: Record<string,string> = {
  motivational:'bg-gradient-to-br from-violet-700 via-fuchsia-600 to-amber-400', teaching:'bg-slate-900',
  'hero-stock':'bg-gradient-to-b from-sky-400 to-emerald-600', cutmaster:'bg-gradient-to-br from-neutral-900 to-violet-900',
  faceless:'bg-gradient-to-br from-indigo-600 to-slate-800', sabbir:'bg-gradient-to-br from-green-900 to-orange-700',
  'smartboard-class':'bg-gradient-to-b from-emerald-700 to-slate-900', 'cutmaster-gradient':'bg-gradient-to-br from-violet-900 to-amber-400',
  'mohai-card-wipe':'bg-gradient-to-br from-amber-100 to-orange-300', 'matro-2-mark-v4':'bg-gradient-to-br from-neutral-900 to-amber-600',
  'small-left-text-right':'bg-gradient-to-r from-slate-700 to-amber-100', 'mobile-layer-frame':'bg-gradient-to-b from-slate-200 to-slate-500', 'motocop-beat':'bg-gradient-to-br from-orange-600 to-neutral-900',
};
const PRESETS: PresetOption[] = ALL_PRESETS.map(p=>({
  id:p.id, name:p.name, tagline:p.screenChange, description:p.description,
  details:[p.font,p.gradientCss,p.animation,'SFX: '+p.sfx,'Layout: '+p.layout,'Transition: '+p.transition],
  previewClassName:SWATCH[p.id]||'bg-slate-800',
}));

export default function PresetsPanel({ preset, setPreset, onApply }: PresetsPanelProps) {
  const active = PRESETS.find((option) => option.id === preset);
  const [beat,setBeat]=useState(()=>{try{return {...BEAT_DEFAULT,...JSON.parse(localStorage.getItem('atlas-beat')||'{}')}}catch{return {...BEAT_DEFAULT}}});
  useEffect(()=>{try{localStorage.setItem('atlas-beat',JSON.stringify(beat))}catch{};window.dispatchEvent(new CustomEvent('atlas-beat',{detail:beat}))},[beat]);

  return (
    <section className="card p-4" aria-label="Presets">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Presets</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Reference style sob ready — one-click apply, font/colour/animation/SFX shoho, pore editable.
          </p>
        </div>
        {active ? (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
            {active.name}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Preset options">
        {PRESETS.map((option) => {
          const selected = option.id === preset;
          return (
            <button
              key={option.id}
              type="button"
              data-preset-id={option.id}
              aria-pressed={selected}
              onClick={() => { setPreset(option.id); const full=ALL_PRESETS.find(p=>p.id===option.id); if(full?.beat) setBeat(full.beat); if(full) onApply?.(full); }}
              className={
                'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ' +
                (selected
                  ? 'border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500'
                  : 'border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] hover:border-gray-300 hover:bg-gray-50 dark:bg-[#181A1F]')
              }
            >
              <span
                aria-hidden="true"
                className={
                  'relative h-14 w-10 shrink-0 overflow-hidden rounded-md ring-1 ring-black/10 ' +
                  option.previewClassName
                }
              >
                {option.previewInnerClassName ? (
                  <span
                    className={
                      'absolute inset-x-0 bottom-0 h-1/2 ' +
                      option.previewInnerClassName
                    }
                  />
                ) : null}
                <span className="absolute inset-x-1.5 bottom-1.5 h-1 rounded-full bg-white dark:bg-[#14161A]/80" />
                <span className="absolute inset-x-2.5 bottom-3 h-1 rounded-full bg-white dark:bg-[#14161A]/50" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[13px] font-bold text-gray-900 dark:text-gray-100">
                    {option.name}
                  </span>
                  <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    {option.tagline}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-gray-600 dark:text-gray-400">
                  {option.description}
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {option.details.map((detail) => (
                    <span
                      key={detail}
                      className="rounded-full bg-gray-100 dark:bg-[#181A1F] px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400"
                    >
                      {detail}
                    </span>
                  ))}
                </span>
              </span>

              <span
                aria-hidden="true"
                className={
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ' +
                  (selected
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-gray-300 bg-white dark:bg-[#14161A] text-transparent')
                }
              >
                <svg
                  viewBox="0 0 12 12"
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2.5 6.5 4.8 8.8 9.5 3.2" />
                </svg>
              </span>
            </button>
          );
        })}
      </div>


      <div className="mt-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3 dark:border-[#26282E] dark:bg-[#181A1F]">
        <label className="flex items-center justify-between gap-3 text-[13px] font-bold">
          <span>Beat (MotoCOP ছন্দ)</span>
          <input type="checkbox" checked={beat.enabled} onChange={e=>setBeat({...beat,enabled:e.target.checked})} className="h-5 w-5 accent-[#FF8A50]" aria-label="Beat on off" />
        </label>
        <p className="mt-1 text-[11px] leading-snug text-gray-500">প্রতি ২.৫–৪ সেকেন্ডে micro-pause: keyword-এ hold, তারপর scale pop, music dip। Freeze না, speaker/board হারাবে না।</p>
        <label className="mt-2 block text-[11px] font-semibold">Beat interval: {beat.interval.toFixed(1)}s
          <input type="range" min={2.5} max={4} step={0.1} value={beat.interval} disabled={!beat.enabled} onChange={e=>setBeat({...beat,interval:Number(e.target.value)})} className="w-full accent-[#FF8A50]" /></label>
        <label className="mt-1 block text-[11px] font-semibold">Hold: {beat.holdMs}ms
          <input type="range" min={100} max={167} step={1} value={beat.holdMs} disabled={!beat.enabled} onChange={e=>setBeat({...beat,holdMs:Number(e.target.value)})} className="w-full accent-[#FF8A50]" /></label>
      </div>
      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-800 ring-1 ring-inset ring-amber-200">
        No template lock without user permission. Choosing a preset only sets
        the starting style — layout, subtitles, and every other setting stay
        fully editable.
      </p>
    </section>
  );
}
