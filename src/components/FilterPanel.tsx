import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';

/**
 * FilterPanel — 16 colour grades (+ Original) with live preview swatches
 * and one intensity slider.
 *
 * The grade itself is a plain CSS `filter` string, so the same value can be
 * applied to a <video>, <img> or canvas preview in the editor and reused at
 * export time:
 *
 *   import FilterPanel, { buildCssFilter } from './components/FilterPanel';
 *
 *   const css = buildCssFilter('teal-orange', 80);
 *   // "brightness(1.016) contrast(1.144) saturate(1.224) hue-rotate(-9.6deg) sepia(0.096)"
 *   <video style={{ filter: css }} />
 *
 * A few grades (teal & orange, neon, sunset…) also carry a tint overlay,
 * because a split-tone look cannot be expressed with filter functions alone.
 * `getFilterOverlay(id, intensity)` returns the overlay style to stack on top
 * of the media with pointer-events-none; it is optional and the CSS filter
 * still reads correctly without it.
 *
 * Intensity is 0–100 and interpolates every parameter back towards neutral,
 * so 0 is always the untouched picture and 100 is the full grade.
 */

export type FilterId =
  | 'none'
  | 'warm'
  | 'teal-orange'
  | 'bw'
  | 'vintage'
  | 'vivid'
  | 'cinematic'
  | 'cool'
  | 'golden-hour'
  | 'faded'
  | 'noir'
  | 'sepia'
  | 'pastel'
  | 'neon'
  | 'moody'
  | 'sunset'
  | 'clean';

export type FilterCategory = 'Cinematic' | 'Warm' | 'Cool' | 'Mono' | 'Stylised';

/** Raw filter-function values at 100% intensity. Neutral is 1 / 1 / 1 / 0 / 0 / 0. */
export interface FilterParams {
  brightness: number;
  contrast: number;
  saturate: number;
  /** degrees */
  hueRotate: number;
  /** 0–1 */
  sepia: number;
  /** 0–1 */
  grayscale: number;
}

export interface ColourFilter {
  id: FilterId;
  name: string;
  desc: string;
  category: FilterCategory | 'Original';
  params: FilterParams;
  /** Optional split-tone tint stacked over the media. */
  overlay?: {
    background: string;
    /** opacity at 100% intensity, scaled linearly by the slider */
    opacity: number;
    mixBlendMode: CSSProperties['mixBlendMode'];
  };
}

const NEUTRAL: FilterParams = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  hueRotate: 0,
  sepia: 0,
  grayscale: 0,
};

function grade(partial: Partial<FilterParams>): FilterParams {
  return { ...NEUTRAL, ...partial };
}

export const COLOUR_FILTERS: ColourFilter[] = [
  {
    id: 'none',
    name: 'Original',
    desc: 'No grade — untouched picture',
    category: 'Original',
    params: grade({}),
  },
  {
    id: 'warm',
    name: 'Warm',
    desc: 'Golden skin-tone colour wash',
    category: 'Warm',
    params: grade({ brightness: 1.05, contrast: 1.06, saturate: 1.22, hueRotate: -8, sepia: 0.28 }),
    overlay: {
      background: 'linear-gradient(160deg, rgba(249,115,22,.55), rgba(234,179,8,.18) 60%, transparent)',
      opacity: 0.28,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    desc: 'Blockbuster split tone, warm skin on cool shadows',
    category: 'Cinematic',
    params: grade({ brightness: 1.02, contrast: 1.18, saturate: 1.28, hueRotate: -12, sepia: 0.12 }),
    overlay: {
      background:
        'linear-gradient(200deg, rgba(13,148,136,.65) 0%, transparent 55%, rgba(249,115,22,.6) 100%)',
      opacity: 0.42,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'bw',
    name: 'Black & White',
    desc: 'Clean monochrome, gentle contrast',
    category: 'Mono',
    params: grade({ brightness: 1.02, contrast: 1.12, grayscale: 1 }),
  },
  {
    id: 'vintage',
    name: 'Vintage',
    desc: 'Faded film print with lifted warmth',
    category: 'Warm',
    params: grade({ brightness: 1.06, contrast: 0.92, saturate: 0.78, hueRotate: -6, sepia: 0.45 }),
    overlay: {
      background: 'radial-gradient(ellipse at center, transparent 55%, rgba(120,72,20,.45) 100%)',
      opacity: 0.5,
      mixBlendMode: 'multiply',
    },
  },
  {
    id: 'vivid',
    name: 'Vivid',
    desc: 'Punchy colour for thumbnails and hooks',
    category: 'Stylised',
    params: grade({ brightness: 1.04, contrast: 1.14, saturate: 1.55 }),
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    desc: 'Desaturated film contrast, cool shadows',
    category: 'Cinematic',
    params: grade({ brightness: 0.96, contrast: 1.22, saturate: 0.88, hueRotate: -6, sepia: 0.08 }),
    overlay: {
      background: 'linear-gradient(180deg, rgba(15,60,70,.5), transparent 45%, rgba(10,16,28,.55))',
      opacity: 0.4,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'cool',
    name: 'Cool',
    desc: 'Blue-leaning matte for night and tech shots',
    category: 'Cool',
    params: grade({ brightness: 1.02, contrast: 1.05, saturate: 0.92, hueRotate: 8 }),
    overlay: {
      background: 'linear-gradient(160deg, rgba(59,130,246,.5), rgba(14,116,144,.25) 70%, transparent)',
      opacity: 0.32,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    desc: 'Late-afternoon sun, glowing highlights',
    category: 'Warm',
    params: grade({ brightness: 1.08, contrast: 1.05, saturate: 1.3, hueRotate: -10, sepia: 0.38 }),
    overlay: {
      background:
        'radial-gradient(circle at 78% 18%, rgba(253,224,71,.75) 0%, rgba(249,115,22,.3) 42%, transparent 72%)',
      opacity: 0.45,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'faded',
    name: 'Faded',
    desc: 'Lifted blacks, soft low-contrast matte',
    category: 'Cinematic',
    params: grade({ brightness: 1.12, contrast: 0.82, saturate: 0.72, sepia: 0.18 }),
  },
  {
    id: 'noir',
    name: 'Noir',
    desc: 'Hard monochrome, deep blacks, bright faces',
    category: 'Mono',
    params: grade({ brightness: 0.92, contrast: 1.45, grayscale: 1 }),
  },
  {
    id: 'sepia',
    name: 'Sepia',
    desc: 'Old-photo brown monochrome',
    category: 'Mono',
    params: grade({ brightness: 1.02, contrast: 1.02, saturate: 0.9, sepia: 0.85 }),
  },
  {
    id: 'pastel',
    name: 'Pastel',
    desc: 'Bright, soft, low-contrast candy colour',
    category: 'Stylised',
    params: grade({ brightness: 1.14, contrast: 0.88, saturate: 0.82, hueRotate: 4 }),
    overlay: {
      background: 'linear-gradient(150deg, rgba(244,114,182,.35), rgba(125,211,252,.3) 80%)',
      opacity: 0.3,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'neon',
    name: 'Neon',
    desc: 'Electric purple-cyan night grade',
    category: 'Stylised',
    params: grade({ brightness: 1.05, contrast: 1.25, saturate: 1.7, hueRotate: 18 }),
    overlay: {
      background: 'linear-gradient(135deg, rgba(124,58,237,.6), transparent 55%, rgba(6,182,212,.6))',
      opacity: 0.45,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'moody',
    name: 'Moody',
    desc: 'Dark, desaturated, heavy shadows',
    category: 'Cinematic',
    params: grade({ brightness: 0.88, contrast: 1.28, saturate: 0.78, sepia: 0.1 }),
    overlay: {
      background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,.6) 100%)',
      opacity: 0.55,
      mixBlendMode: 'multiply',
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    desc: 'Orange-pink sky wash for outdoor shots',
    category: 'Warm',
    params: grade({ brightness: 1.03, contrast: 1.08, saturate: 1.4, hueRotate: -16, sepia: 0.32 }),
    overlay: {
      background: 'linear-gradient(180deg, rgba(236,72,153,.45) 0%, rgba(249,115,22,.5) 60%, transparent)',
      opacity: 0.4,
      mixBlendMode: 'soft-light',
    },
  },
  {
    id: 'clean',
    name: 'Clean',
    desc: 'Neutral polish — slight lift, true colour',
    category: 'Cool',
    params: grade({ brightness: 1.06, contrast: 1.04, saturate: 1.08 }),
  },
];

/** US-spelling alias. */
export const COLOR_FILTERS = COLOUR_FILTERS;

/** The 16 grades, without the Original tile. */
export const FILTER_GRADES: ColourFilter[] = COLOUR_FILTERS.filter((f) => f.id !== 'none');

export function getFilterById(id: string): ColourFilter {
  return COLOUR_FILTERS.find((f) => f.id === id) ?? COLOUR_FILTERS[0];
}

function clampIntensity(intensity: number): number {
  if (!Number.isFinite(intensity)) return 100;
  return Math.min(100, Math.max(0, intensity));
}

/** Trim trailing zeros: 1.140 -> "1.14", 1.000 -> "1". */
function num(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function lerp(neutral: number, target: number, t: number): number {
  return neutral + (target - neutral) * t;
}

/**
 * Build the CSS `filter` value for a grade at a given intensity (0–100).
 * Accepts a filter id or a ColourFilter object. Returns 'none' for the
 * Original grade or at 0% intensity.
 */
export function buildCssFilter(filter: FilterId | ColourFilter | string, intensity = 100): string {
  const def = typeof filter === 'string' ? getFilterById(filter) : filter;
  const t = clampIntensity(intensity) / 100;
  if (def.id === 'none' || t === 0) return 'none';

  const p = def.params;
  const parts: string[] = [];
  const brightness = lerp(NEUTRAL.brightness, p.brightness, t);
  const contrast = lerp(NEUTRAL.contrast, p.contrast, t);
  const saturate = lerp(NEUTRAL.saturate, p.saturate, t);
  const hueRotate = lerp(NEUTRAL.hueRotate, p.hueRotate, t);
  const sepia = lerp(NEUTRAL.sepia, p.sepia, t);
  const grayscale = lerp(NEUTRAL.grayscale, p.grayscale, t);

  if (Math.abs(brightness - 1) > 0.0005) parts.push(`brightness(${num(brightness)})`);
  if (Math.abs(contrast - 1) > 0.0005) parts.push(`contrast(${num(contrast)})`);
  if (Math.abs(saturate - 1) > 0.0005) parts.push(`saturate(${num(saturate)})`);
  if (Math.abs(hueRotate) > 0.05) parts.push(`hue-rotate(${num(hueRotate)}deg)`);
  if (sepia > 0.0005) parts.push(`sepia(${num(sepia)})`);
  if (grayscale > 0.0005) parts.push(`grayscale(${num(grayscale)})`);

  return parts.length > 0 ? parts.join(' ') : 'none';
}

/** Aliases so callers can use whichever name reads best at the call site. */
export const cssFilterFor = buildCssFilter;
export const generateCssFilter = buildCssFilter;

/**
 * Optional split-tone overlay for a grade, scaled by intensity.
 * Stack it over the media: position absolute, inset 0, pointer-events none.
 * Returns null when the grade needs no overlay (or at 0% intensity).
 */
export function getFilterOverlay(
  filter: FilterId | ColourFilter | string,
  intensity = 100,
): CSSProperties | null {
  const def = typeof filter === 'string' ? getFilterById(filter) : filter;
  const t = clampIntensity(intensity) / 100;
  if (!def.overlay || t === 0) return null;
  return {
    background: def.overlay.background,
    opacity: Math.round(def.overlay.opacity * t * 1000) / 1000,
    mixBlendMode: def.overlay.mixBlendMode,
    pointerEvents: 'none',
  };
}

/** Ready-to-spread style for the media element itself. */
export function filterStyle(filter: FilterId | ColourFilter | string, intensity = 100): CSSProperties {
  return { filter: buildCssFilter(filter, intensity) };
}

export interface FilterSelection {
  id: FilterId;
  name: string;
  /** 0–100 */
  intensity: number;
  /** CSS filter value, ready for style={{ filter: css }} */
  css: string;
  /** Optional overlay style to stack over the media, or null */
  overlay: CSSProperties | null;
}

export function makeSelection(id: FilterId, intensity: number): FilterSelection {
  const def = getFilterById(id);
  const clamped = clampIntensity(intensity);
  return {
    id: def.id,
    name: def.name,
    intensity: clamped,
    css: buildCssFilter(def, clamped),
    overlay: getFilterOverlay(def, clamped),
  };
}

export interface FilterPanelProps {
  /** Controlled selected grade. Omit for uncontrolled. */
  value?: FilterId;
  /** Controlled intensity 0–100. Omit for uncontrolled. */
  intensity?: number;
  defaultValue?: FilterId;
  defaultIntensity?: number;
  /** Fires on every grade pick and slider move. */
  onChange?: (selection: FilterSelection) => void;
  /** Fires when the Apply button is pressed. */
  onApply?: (selection: FilterSelection) => void;
  /** Timeline-style callback, e.g. "Filter: Teal & Orange 80%". */
  onAdd?: (label: string) => void;
  /** Optional still/frame URL used inside every preview swatch. */
  previewSrc?: string;
  className?: string;
}

const CATEGORIES: Array<'All' | FilterCategory> = ['All', 'Cinematic', 'Warm', 'Cool', 'Mono', 'Stylised'];

/**
 * Synthetic test scene (sky, sun, hills, skin-tone disc, colour bars) so every
 * swatch shows what the grade does to sky, skin and saturated colour without
 * needing a loaded clip. Replaced by previewSrc when one is supplied.
 */
function PreviewScene({ def, intensity, previewSrc }: { def: ColourFilter; intensity: number; previewSrc?: string }) {
  const overlay = getFilterOverlay(def, intensity);
  return (
    <span className="absolute inset-0 block overflow-hidden" aria-hidden="true">
      <span className="absolute inset-0 block" style={filterStyle(def, intensity)}>
        {previewSrc ? (
          <img src={previewSrc} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <>
            <span
              className="absolute inset-0 block"
              style={{ background: 'linear-gradient(180deg,#38bdf8 0%,#bae6fd 42%,#fde68a 68%,#f59e0b 100%)' }}
            />
            <span
              className="absolute block rounded-full"
              style={{
                right: '14%',
                top: '12%',
                width: '26%',
                paddingTop: '26%',
                background: 'radial-gradient(circle,#fff7cc 0%,#fbbf24 62%,rgba(251,191,36,0) 74%)',
              }}
            />
            <span
              className="absolute block"
              style={{
                left: '-10%',
                bottom: '18%',
                width: '75%',
                height: '46%',
                background: 'linear-gradient(160deg,#166534,#14532d)',
                clipPath: 'polygon(0 100%, 38% 18%, 72% 62%, 100% 100%)',
              }}
            />
            <span
              className="absolute block"
              style={{
                right: '-12%',
                bottom: '10%',
                width: '72%',
                height: '40%',
                background: 'linear-gradient(200deg,#0f766e,#134e4a)',
                clipPath: 'polygon(0 100%, 30% 34%, 64% 8%, 100% 100%)',
              }}
            />
            {/* skin-tone disc: grades live or die on how skin survives */}
            <span
              className="absolute block rounded-full ring-2 ring-black/10"
              style={{
                left: '10%',
                top: '14%',
                width: '24%',
                paddingTop: '24%',
                background: 'radial-gradient(circle at 38% 32%,#f6cfae 0%,#e0a878 58%,#b97a4e 100%)',
              }}
            />
            <span className="absolute inset-x-0 bottom-0 flex h-[13%]">
              {['#dc2626', '#f97316', '#eab308', '#16a34a', '#2563eb', '#7c3aed'].map((c) => (
                <span key={c} className="block h-full flex-1" style={{ background: c }} />
              ))}
            </span>
          </>
        )}
      </span>
      {overlay && <span className="absolute inset-0 block" style={overlay} />}
    </span>
  );
}

export default function FilterPanel({
  value,
  intensity: intensityProp,
  defaultValue = 'none',
  defaultIntensity = 85,
  onChange,
  onApply,
  onAdd,
  previewSrc,
  className = '',
}: FilterPanelProps) {
  const [internalId, setInternalId] = useState<FilterId>(defaultValue);
  const [internalIntensity, setInternalIntensity] = useState<number>(() => clampIntensity(defaultIntensity));
  const [category, setCategory] = useState<'All' | FilterCategory>('All');
  const [comparing, setComparing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState('');

  const selectedId = value ?? internalId;
  const intensity = clampIntensity(intensityProp ?? internalIntensity);
  const selected = getFilterById(selectedId);
  const selection = useMemo(() => makeSelection(selectedId, intensity), [selectedId, intensity]);

  const visible = useMemo(
    () =>
      COLOUR_FILTERS.filter(
        (f) => category === 'All' || f.category === category || f.id === 'none',
      ),
    [category],
  );

  const emit = (id: FilterId, nextIntensity: number) => {
    onChange?.(makeSelection(id, nextIntensity));
  };

  const pick = (id: FilterId) => {
    if (value === undefined) setInternalId(id);
    setCopied(false);
    emit(id, intensity);
  };

  const setIntensity = (next: number) => {
    const clamped = clampIntensity(next);
    if (intensityProp === undefined) setInternalIntensity(clamped);
    setCopied(false);
    emit(selectedId, clamped);
  };

  const reset = () => {
    if (value === undefined) setInternalId('none');
    if (intensityProp === undefined) setInternalIntensity(clampIntensity(defaultIntensity));
    setApplied('');
    emit('none', clampIntensity(defaultIntensity));
  };

  const apply = () => {
    onApply?.(selection);
    onAdd?.(
      selectedId === 'none'
        ? 'Filter: Original'
        : `Filter: ${selected.name} ${Math.round(intensity)}%`,
    );
    setApplied(
      selectedId === 'none' ? 'Original (no grade)' : `${selected.name} at ${Math.round(intensity)}%`,
    );
  };

  const copyCss = async () => {
    const text = `filter: ${selection.css};`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const sliderDisabled = selectedId === 'none';

  return (
    <section className={`card flex w-full flex-col gap-3 p-4 ${className}`} aria-label="Colour filters">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Filters
          </h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
            {FILTER_GRADES.length} grades
          </span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
        >
          Reset
        </button>
      </header>

      {/* Large preview of the selected grade; hold Compare to see the original. */}
      <div className="relative h-36 overflow-hidden rounded-xl bg-gray-900 ring-1 ring-black/5 dark:ring-white/10">
        <PreviewScene
          def={comparing ? COLOUR_FILTERS[0] : selected}
          intensity={comparing ? 100 : intensity}
          previewSrc={previewSrc}
        />
        <span className="absolute bottom-2 left-2 rounded-md bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
          {comparing
            ? 'Original'
            : selectedId === 'none'
              ? 'Original'
              : `${selected.name} · ${Math.round(intensity)}%`}
        </span>
        <button
          type="button"
          disabled={sliderDisabled}
          onPointerDown={() => setComparing(true)}
          onPointerUp={() => setComparing(false)}
          onPointerLeave={() => setComparing(false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') setComparing(true);
          }}
          onKeyUp={() => setComparing(false)}
          onBlur={() => setComparing(false)}
          aria-pressed={comparing}
          className="absolute bottom-2 right-2 rounded-md bg-black/55 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Hold to compare
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter grades by category">
        {CATEGORIES.map((c) => {
          const active = category === c;
          const count =
            c === 'All' ? FILTER_GRADES.length : FILTER_GRADES.filter((f) => f.category === c).length;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={active}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                active
                  ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:bg-[#181A1F] dark:text-gray-400 dark:hover:bg-[#26282E] dark:hover:text-gray-100'
              }`}
            >
              {c}
              <span className={`ml-1.5 tabular-nums ${active ? 'opacity-60' : 'text-gray-400 dark:text-gray-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="grid max-h-[420px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4"
        role="radiogroup"
        aria-label="Colour grade"
      >
        {visible.map((def) => {
          const active = def.id === selectedId;
          return (
            <button
              key={def.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${def.name} — ${def.desc}`}
              title={`${def.name} — ${def.desc}`}
              onClick={() => pick(def.id)}
              className={`group overflow-hidden rounded-xl border bg-white text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:bg-[#181A1F] ${
                active
                  ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/40'
                  : 'border-gray-200 hover:border-gray-300 dark:border-[#26282E] dark:hover:border-[#333b47]'
              }`}
            >
              <span className="relative block h-14 overflow-hidden bg-gray-900">
                {/* Swatches preview at the current intensity, so the slider
                    visibly strengthens/weakens every grade at once. */}
                <PreviewScene def={def} intensity={def.id === 'none' ? 100 : intensity} previewSrc={previewSrc} />
                {active && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF8A50] text-white ring-2 ring-black/25">
                    <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden="true">
                      <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                )}
              </span>
              <span
                className={`block truncate px-2 py-1.5 text-[11px] font-bold leading-tight ${
                  active ? 'text-[#E97543] dark:text-[#FF8A50]' : 'text-gray-700 dark:text-gray-300'
                }`}
              >
                {def.name}
              </span>
            </button>
          );
        })}
      </div>

      <p className="min-h-4 px-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400" aria-live="polite">
        {selected.desc}
        {selected.overlay && selectedId !== 'none' ? ' Includes a split-tone overlay.' : ''}
      </p>

      <div>
        <div className="flex items-baseline justify-between px-0.5">
          <label htmlFor="filter-intensity" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            Intensity
          </label>
          <span className="text-xs font-bold tabular-nums text-gray-900 dark:text-gray-100">
            {sliderDisabled ? '—' : `${Math.round(intensity)}%`}
          </span>
        </div>
        <input
          id="filter-intensity"
          type="range"
          min={0}
          max={100}
          step={1}
          value={intensity}
          disabled={sliderDisabled}
          onChange={(e) => setIntensity(Number(e.target.value))}
          onDoubleClick={() => setIntensity(clampIntensity(defaultIntensity))}
          aria-label={`${selected.name} intensity`}
          aria-valuetext={sliderDisabled ? 'Not applicable to Original' : `${Math.round(intensity)} percent`}
          className="atlas-range w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        />
        <div className="flex justify-between px-0.5 text-[10px] font-medium tabular-nums text-gray-400 dark:text-gray-500">
          <span>0% original</span>
          <span>100% full grade</span>
        </div>
      </div>

      <div className="flex items-stretch gap-2">
        <code
          className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-lg bg-gray-100 px-2.5 py-2 font-mono text-[11px] leading-5 text-gray-700 dark:bg-[#181A1F] dark:text-gray-300"
          title={`filter: ${selection.css};`}
        >
          filter: {selection.css};
        </code>
        <button
          type="button"
          onClick={copyCss}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
        >
          {copied ? 'Copied' : 'Copy CSS'}
        </button>
        <button
          type="button"
          onClick={apply}
          aria-label={
            selectedId === 'none'
              ? 'Apply Original (no grade)'
              : `Apply ${selected.name} at ${Math.round(intensity)} percent`
          }
          className="shrink-0 rounded-lg bg-[#FF8A50] px-3.5 text-xs font-bold text-[#1B100B] shadow-sm transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:scale-[0.97] dark:focus-visible:ring-offset-[#181A1F]"
        >
          Apply
        </button>
      </div>

      {applied && (
        <p
          className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300"
          role="status"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Applied: {applied}
        </p>
      )}
    </section>
  );
}
