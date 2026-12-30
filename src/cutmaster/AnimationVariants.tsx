import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

interface AnimationVariantsProps {
  onAdd?: (t: string) => void;
}

type VariantId =
  | 'fade-blur'
  | 'pop'
  | 'rise'
  | 'slide'
  | 'zoom'
  | 'wipe'
  | 'karaoke';

interface VariantDef {
  id: VariantId;
  name: string;
  desc: string;
  easing: string;
  bestFor: string;
}

const VARIANTS: VariantDef[] = [
  { id: 'fade-blur', name: 'Fade Blur', desc: 'Soft focus pull into sharp text', easing: 'cubic-bezier(.22,.61,.36,1)', bestFor: 'Titles' },
  { id: 'pop', name: 'Pop', desc: 'Springy overshoot on the beat', easing: 'cubic-bezier(.2,1.4,.3,1)', bestFor: 'Hooks' },
  { id: 'rise', name: 'Rise', desc: 'Floats up from below, settles clean', easing: 'cubic-bezier(.22,.61,.36,1)', bestFor: 'Captions' },
  { id: 'slide', name: 'Slide', desc: 'Enters fast from the left edge', easing: 'cubic-bezier(.16,1,.3,1)', bestFor: 'Labels' },
  { id: 'zoom', name: 'Zoom', desc: 'Smooth scale down into place', easing: 'cubic-bezier(.22,.61,.36,1)', bestFor: 'Numbers' },
  { id: 'wipe', name: 'Wipe', desc: 'Revealed left to right like a marker', easing: 'cubic-bezier(.65,0,.35,1)', bestFor: 'Underlines' },
  { id: 'karaoke', name: 'Karaoke', desc: 'Each word lights up as it is spoken', easing: 'linear', bestFor: 'Subtitles' },
];

const MIN_DURATION = 0.2;
const MAX_DURATION = 2;
const DEFAULT_DURATION = 0.6;
const DEFAULT_TEXT = 'Learn. Focus. Win.';

const KEYFRAMES = `
@keyframes av-fade-blur{0%{opacity:0;filter:blur(14px);transform:scale(1.04)}100%{opacity:1;filter:blur(0);transform:scale(1)}}
@keyframes av-pop{0%{opacity:0;transform:translateY(10px) scale(.6);filter:blur(6px)}60%{opacity:1;transform:translateY(0) scale(1.08);filter:blur(0)}100%{opacity:1;transform:scale(1)}}
@keyframes av-rise{0%{opacity:0;transform:translateY(22px)}100%{opacity:1;transform:translateY(0)}}
@keyframes av-slide{0%{opacity:0;transform:translateX(-44px)}100%{opacity:1;transform:translateX(0)}}
@keyframes av-zoom{0%{opacity:0;transform:scale(1.45)}100%{opacity:1;transform:scale(1)}}
@keyframes av-wipe{0%{clip-path:inset(0 100% 0 0)}100%{clip-path:inset(0 0 0 0)}}
@keyframes av-karaoke{0%{background-color:transparent;color:rgba(255,255,255,.45)}25%,100%{background-color:#793CD5;color:#fff}}
@keyframes av-progress{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){.av-anim{animation:none!important}}
`;

function formatDuration(seconds: number): string {
  return `${seconds.toFixed(2)}s`;
}

function PreviewText({
  variant,
  text,
  duration,
}: {
  variant: VariantDef;
  text: string;
  duration: number;
}) {
  const baseClass =
    'av-anim inline-block max-w-full truncate px-1 text-center text-[15px] font-extrabold leading-tight tracking-tight text-white';

  if (variant.id === 'karaoke') {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const shown = words.length > 0 ? words : ['Karaoke'];
    const wordDuration = duration / shown.length;
    return (
      <span className="flex max-w-full flex-wrap items-center justify-center gap-x-1 gap-y-0.5 px-2">
        {shown.map((word, i) => (
          <span
            key={`${word}-${i}`}
            className="av-anim rounded px-1 text-[15px] font-extrabold leading-tight tracking-tight"
            style={{
              animation: `av-karaoke ${wordDuration}s linear ${i * wordDuration}s both`,
            }}
          >
            {word}
          </span>
        ))}
      </span>
    );
  }

  const style: CSSProperties = {
    animation: `av-${variant.id} ${duration}s ${variant.easing} both`,
  };

  return (
    <span className={baseClass} style={style} title={text}>
      {text.trim() || variant.name}
    </span>
  );
}

export default function AnimationVariants({ onAdd }: AnimationVariantsProps) {
  const [duration, setDuration] = useState<number>(DEFAULT_DURATION);
  const [previewText, setPreviewText] = useState<string>(DEFAULT_TEXT);
  const [selected, setSelected] = useState<VariantId>('pop');
  const [lastAdded, setLastAdded] = useState<string>('');
  const [replayKeys, setReplayKeys] = useState<Record<VariantId, number>>(
    () =>
      Object.fromEntries(VARIANTS.map((v) => [v.id, 0])) as Record<
        VariantId,
        number
      >,
  );
  const firstDuration = useRef(true);

  const replay = (id: VariantId) =>
    setReplayKeys((prev) => ({ ...prev, [id]: prev[id] + 1 }));

  const replayAll = () =>
    setReplayKeys((prev) =>
      Object.fromEntries(
        VARIANTS.map((v) => [v.id, prev[v.id] + 1]),
      ) as Record<VariantId, number>,
    );

  // Live preview: after the duration slider settles, replay every variant
  // at the new speed so the change is visible without another click.
  useEffect(() => {
    if (firstDuration.current) {
      firstDuration.current = false;
      return;
    }
    const timer = window.setTimeout(replayAll, 300);
    return () => window.clearTimeout(timer);
    // replayAll only bumps counters; duration is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration]);

  const select = (variant: VariantDef) => {
    setSelected(variant.id);
    replay(variant.id);
  };

  const add = (variant: VariantDef) => {
    const label = `${variant.name} ${formatDuration(duration)}`;
    onAdd?.(label);
    setLastAdded(label);
    setSelected(variant.id);
    replay(variant.id);
  };

  const reset = () => {
    setDuration(DEFAULT_DURATION);
    setPreviewText(DEFAULT_TEXT);
    setLastAdded('');
    replayAll();
  };

  return (
    <section
      className="card flex w-full flex-col gap-3 p-4"
      aria-label="Animation variants"
    >
      <style>{KEYFRAMES}</style>

      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Animation
          </h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
            {VARIANTS.length}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={replayAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path
                d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Replay all
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
          >
            Reset
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-2.5">
        <div>
          <label
            htmlFor="av-preview-text"
            className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500"
          >
            Preview text
          </label>
          <input
            id="av-preview-text"
            type="text"
            value={previewText}
            maxLength={48}
            onChange={(e) => setPreviewText(e.target.value)}
            onBlur={replayAll}
            placeholder={DEFAULT_TEXT}
            className="field"
          />
        </div>

        <div>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <label
              htmlFor="av-duration"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500"
            >
              Duration
            </label>
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-gray-700 dark:bg-[#26282E] dark:text-gray-200">
              {formatDuration(duration)}
            </span>
          </div>
          <input
            id="av-duration"
            type="range"
            min={MIN_DURATION}
            max={MAX_DURATION}
            step={0.05}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            onDoubleClick={() => setDuration(DEFAULT_DURATION)}
            aria-label={`Animation duration, ${formatDuration(duration)}`}
            className="w-full cursor-pointer"
          />
          <div className="mt-0.5 flex justify-between text-[10px] font-medium tabular-nums text-gray-400 dark:text-gray-500">
            <span>{formatDuration(MIN_DURATION)} fast</span>
            <span>{formatDuration(MAX_DURATION)} slow</span>
          </div>
        </div>
      </div>

      {lastAdded && (
        <p
          className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300"
          role="status"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path
              d="M4 12.5l5 5L20 6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Added to timeline: {lastAdded}
        </p>
      )}

      <div className="grid max-h-[560px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {VARIANTS.map((variant) => {
          const isSelected = selected === variant.id;
          return (
            <article
              key={variant.id}
              className={`rounded-xl border bg-white p-2.5 transition dark:bg-[#181A1F] ${
                isSelected
                  ? 'border-[#FF8A50] shadow-sm ring-1 ring-[#FF8A50]/40'
                  : 'border-gray-200 hover:border-gray-300 hover:shadow-sm dark:border-[#26282E] dark:hover:border-[#333b47] dark:hover:shadow-none'
              }`}
            >
              <div
                className="relative flex h-20 items-center justify-center overflow-hidden rounded-lg ring-1 ring-black/5 dark:ring-white/10"
                style={{
                  background:
                    'radial-gradient(circle at 50% 0%,#2b2e36 0%,#14161A 62%)',
                }}
                onMouseEnter={() => replay(variant.id)}
              >
                <span className="absolute left-2 top-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] font-semibold text-white/80 backdrop-blur-sm">
                  {variant.bestFor}
                </span>
                <button
                  type="button"
                  onClick={() => replay(variant.id)}
                  aria-label={`Replay ${variant.name} preview`}
                  title={`Replay ${variant.name}`}
                  className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md bg-black/50 text-white backdrop-blur-sm transition hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <path
                      d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                <div
                  key={replayKeys[variant.id]}
                  className="flex max-w-full items-center justify-center px-3"
                >
                  <PreviewText
                    variant={variant}
                    text={previewText}
                    duration={duration}
                  />
                </div>

                <div
                  key={`bar-${replayKeys[variant.id]}`}
                  className="av-anim absolute bottom-0 left-0 h-0.5 w-full origin-left bg-[#FF8A50]"
                  style={{
                    animation: `av-progress ${duration}s linear both`,
                  }}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
                <button
                  type="button"
                  onClick={() => select(variant)}
                  aria-pressed={isSelected}
                  className="min-w-0 truncate text-left text-[13px] font-bold text-gray-900 transition hover:text-[#FF8A50] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:text-gray-100"
                >
                  {variant.name}
                </button>
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-gray-400 dark:text-gray-500">
                  {formatDuration(duration)}
                </span>
              </div>
              <p className="mt-0.5 min-h-8 px-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400">
                {variant.desc}
              </p>

              <div className="mt-1.5 flex items-center gap-1.5 px-0.5">
                <button
                  type="button"
                  onClick={() => replay(variant.id)}
                  aria-label={`Replay ${variant.name}`}
                  className="flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
                >
                  Replay
                </button>
                <button
                  type="button"
                  onClick={() => add(variant)}
                  aria-label={`Add ${variant.name} at ${formatDuration(duration)}`}
                  className="flex-1 rounded-lg bg-[#FF8A50] px-2 py-1.5 text-xs font-bold text-[#20140D] shadow-sm transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:scale-[0.97] dark:focus-visible:ring-offset-[#181A1F]"
                >
                  + Add
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
