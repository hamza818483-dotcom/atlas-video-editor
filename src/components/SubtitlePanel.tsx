import { useId } from 'react';
import type { SubtitleStyle } from '../types';

type SetSubtitle = (
  next: SubtitleStyle | ((prev: SubtitleStyle) => SubtitleStyle),
) => void;

interface SubtitlePanelProps {
  subtitle: SubtitleStyle;
  setSubtitle: SetSubtitle;
}

const ENTRANCE_OPTIONS = [
  { value: 'fade-blur-drift', label: 'Fade blur drift' },
  { value: 'pop', label: 'Pop' },
  { value: 'word-stagger', label: 'Word stagger' },
] as const;

const labelClass = 'block text-xs font-semibold uppercase tracking-wide text-gray-500';
const inputClass =
  'mt-1.5 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
const rangeClass = 'mt-2 w-full cursor-pointer';

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export default function SubtitlePanel({ subtitle, setSubtitle }: SubtitlePanelProps) {
  const uid = useId().replace(/:/g, '');
  const ids = {
    small: `${uid}-small`,
    hero: `${uid}-hero`,
    heroColor: `${uid}-hero-color`,
    gradient: `${uid}-gradient`,
    scrim: `${uid}-scrim`,
    size: `${uid}-size`,
    entrance: `${uid}-entrance`,
    sfx: `${uid}-sfx`,
  };

  const update = <K extends keyof SubtitleStyle>(key: K, value: SubtitleStyle[K]) => {
    setSubtitle((prev) => ({ ...prev, [key]: value }));
  };

  const heroColor = isHexColor(subtitle.heroColor) ? subtitle.heroColor : '#F5A623';
  const scrimPercent = Math.round(subtitle.scrimOpacity * 100);
  const sizePercent = Math.round(subtitle.size * 100);

  return (
    <section className="card p-4" aria-label="Subtitle style">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900">Subtitles</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Two-tier CutMaster style: small line, hero keyword below.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
          Bottom only
        </span>
      </div>

      {/* Live preview */}
      <div
        className="relative mb-4 flex h-32 items-end justify-center overflow-hidden rounded-xl bg-gradient-to-b from-stone-700 via-stone-900 to-black px-4 pb-4"
        aria-hidden="true"
      >
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent"
          style={{ opacity: Math.min(Math.max(subtitle.scrimOpacity, 0), 1) }}
        />
        <div
          className="relative text-center leading-tight"
          style={{ transform: `scale(${Math.min(Math.max(subtitle.size, 0.5), 1.8)})` }}
        >
          <div className="text-[13px] font-semibold text-white">
            {subtitle.small || 'Small line'}
          </div>
          <div
            className="text-[28px] font-extrabold"
            style={
              subtitle.gradient
                ? {
                    backgroundImage: 'linear-gradient(180deg, #FFE873 0%, #F5A623 55%, #E8890C 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }
                : { color: heroColor }
            }
          >
            {subtitle.hero || 'Hero word'}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor={ids.small} className={labelClass}>
            Small text
          </label>
          <input
            id={ids.small}
            type="text"
            value={subtitle.small}
            onChange={(event) => update('small', event.target.value)}
            placeholder="e.g. মাত্র দুই মার্কের জন্য"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={ids.hero} className={labelClass}>
            Hero text
          </label>
          <input
            id={ids.hero}
            type="text"
            value={subtitle.hero}
            onChange={(event) => update('hero', event.target.value)}
            placeholder="e.g. গুরুত্বপূর্ণ"
            className={inputClass}
          />
        </div>

        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor={ids.heroColor} className={labelClass}>
              Hero color
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id={ids.heroColor}
                type="color"
                value={heroColor}
                onChange={(event) => update('heroColor', event.target.value)}
                disabled={subtitle.gradient}
                className="h-9 w-12 cursor-pointer rounded-lg border border-gray-200 bg-white p-1 disabled:cursor-not-allowed disabled:opacity-40"
              />
              <span className="font-mono text-xs uppercase text-gray-500">{heroColor}</span>
            </div>
          </div>
          <p className="pb-1 text-[11px] leading-snug text-gray-400">
            {subtitle.gradient ? 'Gradient is on, color picker paused.' : 'Used when gradient is off.'}
          </p>
        </div>

        <label
          htmlFor={ids.gradient}
          className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2.5"
        >
          <span>
            <span className="block text-sm font-semibold text-gray-900">Gradient hero</span>
            <span className="block text-xs text-gray-500">
              CutMaster yellow-orange (#FFE873 to #E8890C)
            </span>
          </span>
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-5 w-9 rounded-full ring-1 ring-black/10"
              style={{ backgroundImage: 'linear-gradient(90deg, #FFE873, #F5A623, #E8890C)' }}
            />
            <input
              id={ids.gradient}
              type="checkbox"
              checked={subtitle.gradient}
              onChange={(event) => update('gradient', event.target.checked)}
              className="h-4 w-4 cursor-pointer accent-amber-500"
            />
          </span>
        </label>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor={ids.scrim} className={labelClass}>
              Scrim opacity
            </label>
            <span className="text-xs font-semibold tabular-nums text-gray-700">{scrimPercent}%</span>
          </div>
          <input
            id={ids.scrim}
            type="range"
            min={0}
            max={0.65}
            step={0.01}
            value={subtitle.scrimOpacity}
            onChange={(event) => update('scrimOpacity', Number(event.target.value))}
            className={rangeClass}
          />
          <p className="mt-1 text-[11px] text-gray-400">
            Kept low: soft black shadow behind the lower font area only.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor={ids.size} className={labelClass}>
              Size
            </label>
            <span className="text-xs font-semibold tabular-nums text-gray-700">{sizePercent}%</span>
          </div>
          <input
            id={ids.size}
            type="range"
            min={0.7}
            max={1.6}
            step={0.05}
            value={subtitle.size}
            onChange={(event) => update('size', Number(event.target.value))}
            className={rangeClass}
          />
        </div>

        <div>
          <label htmlFor={ids.entrance} className={labelClass}>
            Entrance
          </label>
          <select
            id={ids.entrance}
            value={subtitle.entrance}
            onChange={(event) => update('entrance', event.target.value)}
            className={inputClass}
          >
            {ENTRANCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <label
          htmlFor={ids.sfx}
          className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2.5"
        >
          <span>
            <span className="block text-sm font-semibold text-gray-900">SFX pop</span>
            <span className="block text-xs text-gray-500">Short pop when the hero word lands.</span>
          </span>
          <input
            id={ids.sfx}
            type="checkbox"
            checked={subtitle.sfx}
            onChange={(event) => update('sfx', event.target.checked)}
            className="h-4 w-4 cursor-pointer accent-amber-500"
          />
        </label>

        <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-600 ring-1 ring-gray-100">
          Position is fixed: subtitles always sit at the bottom, never over the face. The scrim
          covers the lower font area only, so the face stays clear.
        </p>
      </div>
    </section>
  );
}
