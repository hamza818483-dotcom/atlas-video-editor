import { useState } from 'react';

export type TransitionType =
  | 'hard-cut'
  | 'light-leak'
  | 'white-flash'
  | 'blur-whip'
  | 'punch-zoom'
  | 'fade';

export interface TransitionsPanelProps {
  transition: string;
  setTransition: (transition: string,duration:number) => void;
  clipSelected?:boolean;
}

interface TransitionOption {
  id: TransitionType;
  name: string;
  description: string;
  defaultDuration: number;
  minDuration: number;
  maxDuration: number;
  previewClassName: string;
}

const TRANSITIONS: TransitionOption[] = [
  {
    id: 'hard-cut',
    name: 'Hard Cut',
    description: 'Instant switch between clips. Clean, direct, and best for fast-paced edits.',
    defaultDuration: 0,
    minDuration: 0,
    maxDuration: 0,
    previewClassName: 'bg-[linear-gradient(90deg,#111827_0_50%,#16a34a_50%_100%)]',
  },
  {
    id: 'light-leak',
    name: 'Light Leak',
    description: 'Warm light washes across the frame as the next clip comes in.',
    defaultDuration: 0.6,
    minDuration: 0.2,
    maxDuration: 1.5,
    previewClassName:
      'bg-[linear-gradient(100deg,#111827_0%,#b45309_38%,#fde68a_52%,#065f46_100%)]',
  },
  {
    id: 'white-flash',
    name: 'White Flash',
    description: 'A short burst of white between clips for emphasis and energy.',
    defaultDuration: 0.25,
    minDuration: 0.1,
    maxDuration: 0.8,
    previewClassName:
      'bg-[linear-gradient(90deg,#111827_0_38%,#ffffff_50%,#16a34a_62%_100%)]',
  },
  {
    id: 'blur-whip',
    name: 'Blur Whip',
    description: 'Fast sideways motion blur that carries the eye into the next scene.',
    defaultDuration: 0.4,
    minDuration: 0.15,
    maxDuration: 1,
    previewClassName:
      'bg-[repeating-linear-gradient(90deg,#111827_0_10px,#6b7280_10px_16px,#16a34a_16px_30px)]',
  },
  {
    id: 'punch-zoom',
    name: 'Punch Zoom',
    description: 'Quick zoom-in punch on the cut to land a key word or moment.',
    defaultDuration: 0.35,
    minDuration: 0.15,
    maxDuration: 1,
    previewClassName:
      'bg-[radial-gradient(circle_at_center,#16a34a_0_18%,#374151_19%_42%,#111827_43%_100%)]',
  },
  {
    id: 'fade',
    name: 'Fade',
    description: 'Fade into the clip over the underlying image or background.',
    defaultDuration: 0.5,
    minDuration: 0.2,
    maxDuration: 1.5,
    previewClassName: 'bg-[linear-gradient(90deg,#111827_0%,#9ca3af_50%,#16a34a_100%)]',
  },
];

const initialDurations = (): Record<TransitionType, number> =>
  Object.fromEntries(
    TRANSITIONS.map((option) => [option.id, option.defaultDuration]),
  ) as Record<TransitionType, number>;

export default function TransitionsPanel({ transition, setTransition,clipSelected }: TransitionsPanelProps) {
  const [durations, setDurations] = useState<Record<TransitionType, number>>(initialDurations);

  const updateDuration = (option: TransitionOption, value: number) => {
    setDurations((current) => ({ ...current, [option.id]: value }));
    setTransition(option.id,value);
  };

  return (
    <section className="card p-4" aria-label="Transitions">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Transitions</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {clipSelected?"Applied at the selected clip’s entrance and rendered on export.":"Select a visual clip to apply a transition. Otherwise this chooses the preset."}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
          {TRANSITIONS.find((option) => option.id === transition)?.name ?? 'Hard Cut'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TRANSITIONS.map((option) => {
          const selected = transition === option.id;
          const duration = durations[option.id];
          const instant = option.maxDuration === 0;

          return (
            <article
              key={option.id}
              className={`overflow-hidden rounded-xl border bg-white dark:bg-[#14161A] transition ${
                selected
                  ? 'border-green-600 ring-2 ring-green-600/20'
                  : 'border-gray-200 dark:border-[#26282E] hover:border-gray-300'
              }`}
            >
              <button
                type="button"
                onClick={() => setTransition(option.id,duration)}
                aria-pressed={selected}
                className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
              >
                <span className={`relative block h-14 w-full ${option.previewClassName}`}>
                  <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white dark:bg-[#14161A]/70" />
                  {selected && (
                    <span className="absolute right-2 top-2 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                      Active
                    </span>
                  )}
                </span>
                <span className="block px-3 pt-3">
                  <span className="block text-[13px] font-bold text-gray-900 dark:text-gray-100">{option.name}</span>
                  <span className="mt-1 block min-h-8 text-xs leading-4 text-gray-500 dark:text-gray-400">
                    {option.description}
                  </span>
                </span>
              </button>

              <div className="px-3 pb-3 pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor={`transition-duration-${option.id}`}
                    className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                  >
                    Duration
                  </label>
                  <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300">
                    {instant ? 'Instant' : `${duration.toFixed(2)}s`}
                  </span>
                </div>
                <input
                  id={`transition-duration-${option.id}`}
                  type="range"
                  min={option.minDuration}
                  max={option.maxDuration}
                  step={0.05}
                  value={duration}
                  disabled={instant}
                  onChange={(event) => updateDuration(option, Number(event.target.value))}
                  aria-label={`${option.name} duration in seconds`}
                  className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                />
                <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-gray-400">
                  <span>{instant ? '0s' : `${option.minDuration.toFixed(2)}s`}</span>
                  <span>{instant ? '0s' : `${option.maxDuration.toFixed(2)}s`}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
