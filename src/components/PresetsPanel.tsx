export interface PresetsPanelProps {
  preset: string;
  setPreset: (preset: string) => void;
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
const PRESETS: PresetOption[] = [
  {
    id: 'motivational',
    name: 'Motivational',
    tagline: 'CutMaster gradient',
    description:
      'High-energy motivational reel built on the CutMaster gradient treatment.',
    details: ['Gradient subtitles', 'Centred speaker', 'Punchy cuts'],
    previewClassName:
      'bg-gradient-to-br from-violet-700 via-fuchsia-600 to-amber-400',
  },
  {
    id: 'teaching',
    name: 'Teaching',
    tagline: 'Hero + stock',
    description:
      'Lesson-first layout pairing a hero line with supporting stock visuals.',
    details: ['Hero headline', 'Stock support', 'Clear pacing'],
    previewClassName: 'bg-slate-900',
    previewInnerClassName:
      'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600',
  },
  {
    id: 'hero-stock',
    name: 'Hero+Stock',
    tagline: 'Hero line over stock',
    description:
      'A bold hero statement carried by full-frame stock footage underneath.',
    details: ['Full-frame stock', 'Bold hero text', 'Scrim for legibility'],
    previewClassName:
      'bg-gradient-to-b from-sky-400 via-cyan-500 to-emerald-600',
    previewInnerClassName: 'bg-black/35',
  },
  {
    id: 'cutmaster',
    name: 'CutMaster',
    tagline: 'Fast-cut speaker reel',
    description:
      'Tight, fast-cut speaker reel with word-by-word subtitle emphasis.',
    details: ['Word emphasis', 'Tight cuts', 'Speaker centred'],
    previewClassName:
      'bg-gradient-to-br from-neutral-900 via-neutral-800 to-violet-900',
  },
  {
    id: 'faceless',
    name: 'Faceless',
    tagline: 'Voiceover + visuals',
    description:
      'No on-camera speaker: voiceover drives stock, graphics, and text.',
    details: ['Voiceover-led', 'Stock + graphics', 'No speaker'],
    previewClassName:
      'bg-gradient-to-br from-indigo-600 via-blue-600 to-slate-800',
  },
];

export default function PresetsPanel({ preset, setPreset }: PresetsPanelProps) {
  const active = PRESETS.find((option) => option.id === preset);

  return (
    <section className="card p-4" aria-label="Presets">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Presets</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Each preset is separate. Pick one to start from.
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
              onClick={() => setPreset(option.id)}
              className={
                'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ' +
                (selected
                  ? 'border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500'
                  : 'border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] hover:border-gray-300 hover:bg-gray-50 dark:bg-[#1c2027]')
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
                <span className="absolute inset-x-1.5 bottom-1.5 h-1 rounded-full bg-white dark:bg-[#15181d]/80" />
                <span className="absolute inset-x-2.5 bottom-3 h-1 rounded-full bg-white dark:bg-[#15181d]/50" />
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
                      className="rounded-full bg-gray-100 dark:bg-[#1c2027] px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400"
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
                    : 'border-gray-300 bg-white dark:bg-[#15181d] text-transparent')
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

      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-800 ring-1 ring-inset ring-amber-200">
        No template lock without user permission. Choosing a preset only sets
        the starting style — layout, subtitles, and every other setting stay
        fully editable.
      </p>
    </section>
  );
}
