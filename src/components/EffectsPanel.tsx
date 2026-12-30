import { useState } from 'react';
import type { CSSProperties } from 'react';

interface EffectsPanelProps {
  onAdd: (t: string) => void;
}

interface EffectDef {
  id: string;
  name: string;
  desc: string;
  min: number;
  max: number;
  step: number;
  def: number;
  unit: string;
}

const EFFECTS: EffectDef[] = [
  { id: 'punch-zoom', name: 'Punch Zoom', desc: 'Hard cut-in on the spoken word', min: 130, max: 160, step: 1, def: 145, unit: '%' },
  { id: 'warm-grade', name: 'Warm Grade', desc: 'Golden skin-tone colour wash', min: 0, max: 100, step: 1, def: 40, unit: '%' },
  { id: 'blur-whip', name: 'Blur Whip', desc: 'Motion-blur whip between shots', min: 0, max: 60, step: 1, def: 24, unit: 'px' },
  { id: 'light-leak', name: 'Light Leak', desc: 'Warm flare bleeding from the edge', min: 0, max: 100, step: 1, def: 35, unit: '%' },
  { id: 'white-flash', name: 'White Flash', desc: 'One-frame flash on the beat', min: 0, max: 100, step: 1, def: 70, unit: '%' },
  { id: 'speed-ramp', name: 'Speed Ramp', desc: 'Ease in slow, snap back to speed', min: 50, max: 300, step: 5, def: 150, unit: '%' },
  { id: 'freeze-frame', name: 'Freeze Frame', desc: 'Hold the frame, keep audio running', min: 0.5, max: 3, step: 0.1, def: 1, unit: 's' },
  { id: 'background-blur', name: 'Background Blur', desc: 'Blur behind subject and captions', min: 0, max: 40, step: 1, def: 16, unit: 'px' },
];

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
    case 'background-blur':
      return { ...base, filter: `blur(${Math.min(value / 3, 12)}px)`, transform: 'scale(1.2)' };
    default:
      return base;
  }
}

export default function EffectsPanel({ onAdd }: EffectsPanelProps) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(EFFECTS.map((e) => [e.id, e.def])),
  );
  const [lastAdded, setLastAdded] = useState<string>('');

  const setValue = (id: string, value: number) =>
    setValues((prev) => ({ ...prev, [id]: value }));

  const resetAll = () => {
    setValues(Object.fromEntries(EFFECTS.map((e) => [e.id, e.def])));
    setLastAdded('');
  };

  const add = (effect: EffectDef) => {
    const label = `${effect.name} ${formatValue(effect, values[effect.id] ?? effect.def)}`;
    onAdd(label);
    setLastAdded(label);
  };

  return (
    <section className="card flex w-full flex-col gap-3 p-4" aria-label="Effects">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-gray-900">Effects</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Set the intensity, then add it to the timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900"
        >
          Reset
        </button>
      </header>

      {lastAdded && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800" role="status">
          Added to timeline: {lastAdded}
        </p>
      )}

      <div className="flex max-h-[560px] flex-col gap-3 overflow-y-auto pr-1">
        {EFFECTS.map((effect) => {
          const value = values[effect.id] ?? effect.def;
          const sliderId = `effect-${effect.id}`;
          return (
            <article
              key={effect.id}
              className="rounded-xl border border-gray-200 bg-white p-3 transition hover:border-gray-300"
            >
              <div className="relative h-14 overflow-hidden rounded-lg bg-gray-900">
                <div
                  className="absolute inset-0 transition-all duration-150"
                  style={previewStyle(effect, value)}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="rounded-md bg-black/45 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                    {formatValue(effect, value)}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-bold text-gray-900">{effect.name}</h3>
                <span className="text-xs font-semibold tabular-nums text-green-700">
                  {formatValue(effect, value)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-gray-500">{effect.desc}</p>

              <div className="mt-2.5 flex items-center gap-2.5">
                <label htmlFor={sliderId} className="sr-only">
                  {effect.name} intensity
                </label>
                <span className="text-[10px] font-medium tabular-nums text-gray-400">
                  {formatValue(effect, effect.min)}
                </span>
                <input
                  id={sliderId}
                  type="range"
                  min={effect.min}
                  max={effect.max}
                  step={effect.step}
                  value={value}
                  onChange={(e) => setValue(effect.id, Number(e.target.value))}
                  aria-label={`${effect.name} intensity`}
                  className="min-w-0 flex-1 cursor-pointer"
                />
                <span className="text-[10px] font-medium tabular-nums text-gray-400">
                  {formatValue(effect, effect.max)}
                </span>
                <button
                  type="button"
                  onClick={() => add(effect)}
                  aria-label={`Add ${effect.name} at ${formatValue(effect, value)}`}
                  className="shrink-0 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-700 active:scale-[0.97]"
                >
                  Add
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
