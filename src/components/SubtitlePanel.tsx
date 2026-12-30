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
  { value: 'fade-blur-drift', label: 'Fade blur' },
  { value: 'pop', label: 'Pop' },
  { value: 'word-stagger', label: 'Word stagger' },
] as const;

const KARAOKE_ENTRANCE = 'word-stagger';
const DEFAULT_ENTRANCE = 'fade-blur-drift';

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

interface ToggleProps {
  id: string;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  swatch?: string;
}

function Toggle({ id, title, hint, checked, onChange, swatch }: ToggleProps) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 transition hover:border-[var(--accent)]/50"
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[var(--text)]">{title}</span>
        <span className="block truncate text-xs text-[var(--muted)]">{hint}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2.5">
        {swatch ? (
          <span
            aria-hidden="true"
            className="h-5 w-9 rounded-full ring-1 ring-black/10 dark:ring-white/15"
            style={{ backgroundImage: swatch }}
          />
        ) : null}
        <span className="relative inline-flex">
          <input
            id={id}
            type="checkbox"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="h-6 w-11 rounded-full bg-gray-300 transition-colors peer-checked:bg-[var(--accent)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] dark:bg-gray-600"
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </span>
      </span>
    </label>
  );
}

export default function SubtitlePanel({ subtitle, setSubtitle }: SubtitlePanelProps) {
  const uid = useId().replace(/:/g, '');
  const ids = {
    small: `${uid}-small`,
    hero: `${uid}-hero`,
    heroColor: `${uid}-hero-color`,
    gradient: `${uid}-gradient`,
    karaoke: `${uid}-karaoke`,
    scrim: `${uid}-scrim`,
    size: `${uid}-size`,
    sfx: `${uid}-sfx`,
  };

  const update = <K extends keyof SubtitleStyle>(key: K, value: SubtitleStyle[K]) => {
    setSubtitle((prev) => ({ ...prev, [key]: value }));
  };

  const heroColor = isHexColor(subtitle.heroColor) ? subtitle.heroColor : '#F5A623';
  const scrimPercent = Math.round(subtitle.scrimOpacity * 100);
  const sizePercent = Math.round(subtitle.size * 100);
  const karaoke = subtitle.entrance === KARAOKE_ENTRANCE;

  return (
    <section className="card p-4" aria-label="Subtitle style">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Subtitles</h2>
          <p className="muted mt-0.5 text-xs">Small line, hero keyword below.</p>
        </div>
        <span className="chip shrink-0">Bottom only</span>
      </div>

      {/* Live preview */}
      <div
        className="relative mb-4 flex h-32 items-end justify-center overflow-hidden rounded-xl bg-gradient-to-b from-stone-700 via-stone-900 to-black px-4 pb-4 ring-1 ring-black/10 dark:ring-white/10"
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
          <div className="font-bangla text-[13px] font-semibold text-white">
            {subtitle.small || 'Small line'}
          </div>
          <div
            className="font-bangla text-[28px] font-extrabold"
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
          <label htmlFor={ids.small} className="label">
            Small text
          </label>
          <input
            id={ids.small}
            type="text"
            value={subtitle.small}
            onChange={(event) => update('small', event.target.value)}
            placeholder="e.g. মাত্র দুই মার্কের জন্য"
            className="field font-bangla mt-1.5"
          />
        </div>

        <div>
          <label htmlFor={ids.hero} className="label">
            Hero text
          </label>
          <input
            id={ids.hero}
            type="text"
            value={subtitle.hero}
            onChange={(event) => update('hero', event.target.value)}
            placeholder="e.g. গুরুত্বপূর্ণ"
            className="field font-bangla mt-1.5"
          />
        </div>

        <div className="flex items-end justify-between gap-3">
          <div>
            <label htmlFor={ids.heroColor} className="label">
              Hero color
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id={ids.heroColor}
                type="color"
                value={heroColor}
                onChange={(event) => update('heroColor', event.target.value)}
                disabled={subtitle.gradient}
                className="h-9 w-12 cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--surface2)] p-1 disabled:cursor-not-allowed disabled:opacity-40"
              />
              <span className="font-mono text-xs uppercase text-[var(--muted)]">{heroColor}</span>
            </div>
          </div>
          <p className="pb-1 text-right text-[11px] leading-snug text-[var(--muted)]">
            {subtitle.gradient ? 'Gradient on — picker paused.' : 'Used when gradient is off.'}
          </p>
        </div>

        <Toggle
          id={ids.gradient}
          title="Gradient hero"
          hint="Yellow-orange #FFE873 → #E8890C"
          checked={subtitle.gradient}
          onChange={(checked) => update('gradient', checked)}
          swatch="linear-gradient(90deg, #FFE873, #F5A623, #E8890C)"
        />

        <Toggle
          id={ids.karaoke}
          title="Sabbir karaoke"
          hint="Word-by-word stagger entrance"
          checked={karaoke}
          onChange={(checked) =>
            update('entrance', checked ? KARAOKE_ENTRANCE : DEFAULT_ENTRANCE)
          }
        />

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={ids.scrim} className="label">
              Scrim opacity
            </label>
            <span className="chip tabular-nums">{scrimPercent}%</span>
          </div>
          <input
            id={ids.scrim}
            type="range"
            min={0}
            max={0.65}
            step={0.01}
            value={subtitle.scrimOpacity}
            onChange={(event) => update('scrimOpacity', Number(event.target.value))}
            className="mt-2 w-full cursor-pointer"
          />
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            Soft shadow behind the lower font area only — face stays clear.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={ids.size} className="label">
              Size
            </label>
            <span className="chip tabular-nums">{sizePercent}%</span>
          </div>
          <input
            id={ids.size}
            type="range"
            min={0.7}
            max={1.6}
            step={0.05}
            value={subtitle.size}
            onChange={(event) => update('size', Number(event.target.value))}
            className="mt-2 w-full cursor-pointer"
          />
        </div>

        <div>
          <span className="label" id={`${uid}-entrance-label`}>
            Entrance
          </span>
          <div
            className="mt-1.5 flex flex-wrap gap-1.5"
            role="radiogroup"
            aria-labelledby={`${uid}-entrance-label`}
          >
            {ENTRANCE_OPTIONS.map((option) => {
              const active = subtitle.entrance === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => update('entrance', option.value)}
                  className={`chip transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white dark:border-[var(--accent)]'
                      : 'hover:border-[var(--accent)]/60'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <Toggle
          id={ids.sfx}
          title="SFX pop"
          hint="Short pop when the hero word lands"
          checked={subtitle.sfx}
          onChange={(checked) => update('sfx', checked)}
        />
      </div>
    </section>
  );
}
