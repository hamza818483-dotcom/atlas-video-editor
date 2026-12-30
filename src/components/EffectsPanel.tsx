import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type {VisualEffect} from '../types';
import {EFFECT_LIMITS} from '../lib/clipVisuals';

interface EffectsPanelProps {
  onAdd: (effect:VisualEffect) => void;
  canApply:boolean;
}

type EffectGroup = 'Motion' | 'Light & Colour' | 'Focus';

interface EffectDef {
  id: string;
  name: string;
  desc: string;
  group: EffectGroup;
  min: number;
  max: number;
  step: number;
  def: number;
  unit: string;
}

const EFFECTS: EffectDef[] = [
  { id: 'punch-zoom', name: 'Punch Zoom', desc: 'Hard cut-in on the spoken word', group: 'Motion', min: 130, max: 160, step: 1, def: 145, unit: '%' },
  { id: 'blur-whip', name: 'Blur Whip', desc: 'Motion-blur whip between shots', group: 'Motion', min: 0, max: 60, step: 1, def: 24, unit: 'px' },
  { id: 'warm-grade', name: 'Warm Grade', desc: 'Warm colour wash', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 40, unit: '%' },
  { id: 'light-leak', name: 'Light Leak', desc: 'Warm flare bleeding from the edge', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 35, unit: '%' },
  { id: 'white-flash', name: 'White Flash', desc: 'Soft flash at the clip start', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 70, unit: '%' },
  { id: 'blur', name: 'Blur', desc: 'Softens the entire clip', group: 'Focus', min: 0, max: 40, step: 1, def: 8, unit: 'px' },
  { id: 'sharpen', name: 'Sharpen', desc: 'Enhances local edge detail', group: 'Focus', min: 0, max: 100, step: 1, def: 35, unit: '%' },
  { id: 'vignette', name: 'Vignette', desc: 'Darkens edges of the image', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 55, unit: '%' },
  { id: 'grain', name: 'Film Grain', desc: 'Source-timed synthetic film texture', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 30, unit: '%' },
  { id: 'glow', name: 'Glow', desc: 'Soft screen-blended luminance bloom', group: 'Light & Colour', min: 0, max: 100, step: 1, def: 45, unit: '%' },
  { id: 'background-blur', name: 'Background Blur', desc: 'Fit clip over a blurred copy', group: 'Focus', min: 0, max: 40, step: 1, def: 16, unit: 'px' },
];

const GROUPS: EffectGroup[] = ['Motion', 'Light & Colour', 'Focus'];
type Filter = 'All' | EffectGroup;
const FILTERS: Filter[] = ['All', ...GROUPS];

const GROUP_ICONS: Record<EffectGroup, ReactNode> = {
  Motion: (
    <path d="M3 8h9M3 12h13M3 16h7" strokeLinecap="round" />
  ),
  'Light & Colour': (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" strokeLinecap="round" />
    </>
  ),
  Focus: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

function formatValue(effect: EffectDef, value: number): string {
  const shown = effect.step < 1 ? value.toFixed(1) : String(Math.round(value));
  return `${shown}${effect.unit}`;
}

/** Small live preview swatch that reacts to the intensity slider. */
function previewStyle(effect: EffectDef, value: number): CSSProperties {
  const base: CSSProperties = {
    background: 'linear-gradient(135deg,#334155 0%,#0f766e 55%,#16a34a 100%)',
  };
  switch (effect.id) {
    case 'punch-zoom':
      return { ...base, transform: `scale(${value / 100})` };
    case 'warm-grade':
      return {
        background: `linear-gradient(135deg,rgba(249,115,22,${value / 130}),rgba(234,179,8,${value / 160})),linear-gradient(135deg,#334155,#0f766e)`,
      };
    case 'blur-whip':
      return { ...base, filter: `blur(${Math.min(value / 4, 12)}px)`, transform: 'scaleX(1.15)' };
    case 'light-leak':
      return {
        background: `radial-gradient(circle at 88% 12%,rgba(253,224,71,${value / 100}) 0%,rgba(249,115,22,${value / 160}) 38%,transparent 68%),linear-gradient(135deg,#1e293b,#0f766e)`,
      };
    case 'white-flash':
      return {
        background: `linear-gradient(rgba(255,255,255,${value / 100}),rgba(255,255,255,${value / 100})),linear-gradient(135deg,#334155,#16a34a)`,
      };
    case 'speed-ramp':
      return {
        background: `repeating-linear-gradient(90deg,#0f766e 0 ${Math.max(4, 26 - value / 14)}px,#134e4a ${Math.max(4, 26 - value / 14)}px ${Math.max(8, 40 - value / 10)}px)`,
      };
    case 'freeze-frame':
      return { ...base, filter: `saturate(${1.6 - value / 4}) contrast(1.1)` };
    case 'blur': return {...base,filter:`blur(${value/3}px)`};
    case 'sharpen': return {...base,filter:`contrast(${1+value/100})`};
    case 'vignette': return {background:`radial-gradient(ellipse,transparent 20%,rgba(0,0,0,${value/100}) 100%),linear-gradient(135deg,#334155,#0f766e)`};
    case 'grain': return {...base,background:`repeating-linear-gradient(45deg,rgba(255,255,255,${value/300}) 0 1px,transparent 1px 3px),linear-gradient(135deg,#334155,#0f766e)`};
    case 'glow': return {background:`radial-gradient(circle,rgba(255,239,170,${value/100}),transparent 70%),linear-gradient(135deg,#334155,#0f766e)`};
    case 'background-blur':
      return { ...base, filter: `blur(${Math.min(value / 3, 12)}px)`, transform: 'scale(1.2)' };
    default:
      return base;
  }
}

export default function EffectsPanel({ onAdd,canApply }: EffectsPanelProps) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(EFFECTS.map((e) => [e.id, e.def])),
  );
  const [lastAdded, setLastAdded] = useState<string>('');
  const [filter, setFilter] = useState<Filter>('All');

  const setValue = (id: string, value: number) =>
    setValues((prev) => ({ ...prev, [id]: value }));

  const resetAll = () => {
    setValues(Object.fromEntries(EFFECTS.map((e) => [e.id, e.def])));
    setLastAdded('');
  };

  const add = (effect: EffectDef) => {
    const label = `${effect.name} ${formatValue(effect, values[effect.id] ?? effect.def)}`;
    if(!canApply||!Object.prototype.hasOwnProperty.call(EFFECT_LIMITS,effect.id))return;
    onAdd({id:effect.id as VisualEffect['id'],value:values[effect.id]??effect.def});
    setLastAdded(label);
  };

  const visibleGroups = GROUPS.filter((g) => filter === 'All' || filter === g);

  return (
    <section className="card flex w-full flex-col gap-3 p-4" aria-label="Effects">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">Effects</h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
            {EFFECTS.length}
          </span>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
        >
          Reset all
        </button>
      </header>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter effects">
        {FILTERS.map((f) => {
          const active = filter === f;
          const count = f === 'All' ? EFFECTS.length : EFFECTS.filter((e) => e.group === f).length;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={active}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                active
                  ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:bg-[#181A1F] dark:text-gray-400 dark:hover:bg-[#26282E] dark:hover:text-gray-100'
              }`}
            >
              {f}
              <span className={`ml-1.5 tabular-nums ${active ? 'opacity-60' : 'text-gray-400 dark:text-gray-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <p className="muted text-xs">{canApply?'Effects apply to the selected visual clip and render in export.':'Select a video or image clip to apply effects.'}</p>
      {lastAdded && (
        <p
          className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300"
          role="status"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Applied to selected clip: {lastAdded}
        </p>
      )}

      <div className="flex max-h-[560px] flex-col gap-4 overflow-y-auto pr-1">
        {visibleGroups.map((group) => (
          <div key={group}>
            {filter === 'All' && (
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  {GROUP_ICONS[group]}
                </svg>
                {group}
              </h3>
            )}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {EFFECTS.filter((e) => e.group === group).map((effect) => {
                const value = values[effect.id] ?? effect.def;
                const modified = value !== effect.def;
                const sliderId = `effect-${effect.id}`;
                return (
                  <article
                    key={effect.id}
                    className="group rounded-xl border border-gray-200 bg-white p-2.5 transition hover:border-gray-300 hover:shadow-sm dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-[#333b47] dark:hover:shadow-none"
                  >
                    <div className="relative h-16 overflow-hidden rounded-lg bg-gray-900 ring-1 ring-black/5 dark:ring-white/10">
                      <div
                        className="absolute inset-0 transition-all duration-150"
                        style={previewStyle(effect, value)}
                      />
                      {modified && (
                        <span
                          className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#FF8A50] ring-2 ring-black/25"
                          title="Modified from default"
                        />
                      )}
                      <span className="absolute bottom-2 left-2 rounded-md bg-black/50 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white backdrop-blur-sm">
                        {formatValue(effect, value)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
                      <h4 className="truncate text-[13px] font-bold text-gray-900 dark:text-gray-100">
                        {effect.name}
                      </h4>
                      {modified ? (
                        <button
                          type="button"
                          onClick={() => setValue(effect.id, effect.def)}
                          title={`Reset to ${formatValue(effect, effect.def)}`}
                          aria-label={`Reset ${effect.name} to ${formatValue(effect, effect.def)}`}
                          className="shrink-0 rounded px-1 text-[11px] font-semibold tabular-nums text-[#FF8A50] transition hover:bg-orange-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:hover:bg-orange-500/10"
                        >
                          {formatValue(effect, value)} ↺
                        </button>
                      ) : (
                        <span className="shrink-0 px-1 text-[11px] font-semibold tabular-nums text-gray-400 dark:text-gray-500">
                          {formatValue(effect, value)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 min-h-8 px-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400">
                      {effect.desc}
                    </p>

                    <div className="mt-1 flex items-center gap-2 px-0.5">
                      <label htmlFor={sliderId} className="sr-only">
                        {effect.name} intensity
                      </label>
                      <input
                        id={sliderId}
                        type="range"
                        min={effect.min}
                        max={effect.max}
                        step={effect.step}
                        value={value}
                        onChange={(e) => setValue(effect.id, Number(e.target.value))}
                        onDoubleClick={() => setValue(effect.id, effect.def)}
                        aria-label={`${effect.name} intensity`}
                        className="min-w-0 flex-1 cursor-pointer"
                      />
                      <button
                        type="button"
                        disabled={!canApply||!Object.prototype.hasOwnProperty.call(EFFECT_LIMITS,effect.id)}
                        onClick={() => add(effect)}
                        aria-label={`Add ${effect.name} at ${formatValue(effect, value)}`}
                        className="shrink-0 rounded-lg bg-gradient-to-br from-[#FF8A50] to-[#FF8A50] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:scale-[0.97] dark:focus-visible:ring-offset-[#181A1F]"
                      >
                        {Object.prototype.hasOwnProperty.call(EFFECT_LIMITS,effect.id)?'+ Add':'Planned'}
                      </button>
                    </div>
                    <div className="mt-0.5 flex justify-between px-0.5 text-[10px] font-medium tabular-nums text-gray-400 dark:text-gray-500">
                      <span>{formatValue(effect, effect.min)}</span>
                      <span>{formatValue(effect, effect.max)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
