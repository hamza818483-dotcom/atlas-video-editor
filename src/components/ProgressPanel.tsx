import { useMemo, useState } from "react";

type ProgressKind =
  | "timeline-bar"
  | "dotted-timeline"
  | "step-dots"
  | "counter"
  | "ring"
  | "line-fill"
  | "card-stagger";

interface ProgressElement {
  id: ProgressKind;
  name: string;
  description: string;
  meta: string;
}

const ELEMENTS: ProgressElement[] = [
  {
    id: "timeline-bar",
    name: "Timeline Bar",
    description: "Segmented progress with a moving playhead and time ticks.",
    meta: "Video progress",
  },
  {
    id: "dotted-timeline",
    name: "Dotted Timeline",
    description: "Milestones joined by a dotted path for a journey or plan.",
    meta: "Milestones",
  },
  {
    id: "step-dots",
    name: "Step Dots",
    description: "Clear completed, current and upcoming steps in one row.",
    meta: "Steps",
  },
  {
    id: "counter",
    name: "Counter",
    description: "A large animated number for results, marks or totals.",
    meta: "Number reveal",
  },
  {
    id: "ring",
    name: "Progress Ring",
    description: "A circular percentage ring for a single key result.",
    meta: "Percentage",
  },
  {
    id: "line-fill",
    name: "Line Fill",
    description: "A minimal line that fills from left to right.",
    meta: "Minimal",
  },
  {
    id: "card-stagger",
    name: "Card Stagger",
    description: "Cards rise one after another to reveal a short list.",
    meta: "List reveal",
  },
];

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function TimelineBarPreview({ progress }: { progress: number }) {
  return (
    <div className="flex h-full flex-col justify-center px-4">
      <div className="mb-2 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-neutral-500">
        <span>00:00</span>
        <span className="text-emerald-700 dark:text-emerald-400">{progress}% watched</span>
        <span>00:30</span>
      </div>
      <div className="relative h-2.5 overflow-visible rounded-full bg-gray-200 dark:bg-neutral-700/80">
        <div
          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
        {[25, 50, 75].map((tick) => (
          <span
            key={tick}
            className="absolute top-0 h-full w-px bg-white/80 dark:bg-neutral-900/70"
            style={{ left: `${tick}%` }}
          />
        ))}
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-gray-900 shadow dark:border-neutral-900 dark:bg-neutral-100 transition-all duration-500"
          style={{ left: `${progress}%` }}
        />
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {["Intro", "Concept", "Example", "Result"].map((label, index) => (
          <span
            key={label}
            className={`truncate rounded-md px-1.5 py-1 text-center text-[8px] font-semibold ${
              progress >= (index + 1) * 25
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                : "bg-gray-100 text-gray-400 dark:bg-neutral-800 dark:text-neutral-500"
            }`}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function DottedTimelinePreview({ progress }: { progress: number }) {
  const points = ["Start", "Learn", "Practice", "Test", "Done"];
  return (
    <div className="flex h-full flex-col justify-center px-4">
      <div className="relative mx-2">
        <div className="absolute left-0 right-0 top-[7px] border-t-2 border-dotted border-gray-300 dark:border-neutral-700" />
        <div
          className="absolute left-0 top-[7px] border-t-2 border-dotted border-emerald-600 transition-all dark:border-emerald-500 duration-500"
          style={{ width: `${progress}%` }}
        />
        <div className="relative flex justify-between">
          {points.map((label, index) => {
            const threshold = index * 25;
            const active = progress >= threshold;
            const current = progress >= threshold && progress < threshold + 25;
            return (
              <div key={label} className="flex w-10 flex-col items-center gap-2">
                <span
                  className={`h-4 w-4 rounded-full border-[3px] border-white shadow-sm transition-colors dark:border-neutral-900 ${
                    active ? "bg-emerald-600 dark:bg-emerald-500" : "bg-gray-300 dark:bg-neutral-700"
                  } ${current ? "pp-pulse" : ""}`}
                />
                <span
                  className={`text-[8px] font-semibold ${
                    active ? "text-gray-800 dark:text-neutral-200" : "text-gray-400 dark:text-neutral-500"
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StepDotsPreview({ progress }: { progress: number }) {
  const currentStep = Math.min(4, Math.floor(progress / 25));
  return (
    <div className="flex h-full flex-col items-center justify-center px-4">
      <div className="flex items-center">
        {[0, 1, 2, 3, 4].map((step) => {
          const done = step < currentStep || progress === 100;
          const current = step === currentStep && progress < 100;
          return (
            <div key={step} className="flex items-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                  done
                    ? "bg-emerald-600 text-white dark:bg-emerald-500"
                    : current
                      ? "bg-gray-900 text-white ring-4 ring-gray-200 dark:bg-neutral-100 dark:text-neutral-900 dark:ring-neutral-700/60"
                      : "bg-gray-200 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400"
                }`}
              >
                {done ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m3 8.5 3.2 3L13 4.5" />
                  </svg>
                ) : (
                  step + 1
                )}
              </span>
              {step < 4 && (
                <span
                  className={`h-0.5 w-7 sm:w-9 ${
                    step < currentStep ? "bg-emerald-600 dark:bg-emerald-500" : "bg-gray-200 dark:bg-neutral-800"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[10px] font-semibold text-gray-500 dark:text-neutral-400">
        Step {progress === 100 ? 5 : currentStep + 1} of 5
      </p>
    </div>
  );
}

function CounterPreview({ progress }: { progress: number }) {
  const value = Math.round((progress / 100) * 1248);
  return (
    <div className="flex h-full items-center justify-center gap-5 px-4">
      <div className="text-center">
        <div className="text-[34px] font-extrabold leading-none tracking-tight text-gray-900 tabular-nums dark:text-neutral-50">
          {value.toLocaleString("en-US")}
        </div>
        <div className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-neutral-500">
          Questions solved
        </div>
      </div>
      <div className="flex h-14 items-end gap-1.5" aria-hidden="true">
        {[34, 52, 44, 68, 82, 100].map((height, index) => (
          <span
            key={height}
            className={`w-2.5 rounded-t transition-all duration-500 ${
              progress >= (index + 1) * 16 ? "bg-emerald-600 dark:bg-emerald-500" : "bg-gray-200 dark:bg-neutral-700/80"
            }`}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function RingPreview({ progress }: { progress: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (progress / 100) * circumference;
  return (
    <div className="flex h-full items-center justify-center gap-4 px-4">
      <div className="relative h-[88px] w-[88px] shrink-0">
        <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-gray-200 dark:text-neutral-700/80"
            strokeWidth="9"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="text-emerald-600 transition-all duration-500 dark:text-emerald-500"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold text-gray-900 tabular-nums dark:text-neutral-50">
          {progress}%
        </span>
      </div>
      <div>
        <p className="text-xs font-bold text-gray-900 dark:text-neutral-100">Chapter complete</p>
        <p className="mt-1 max-w-[110px] text-[10px] leading-relaxed text-gray-500 dark:text-neutral-400">
          One clear result, readable at a glance.
        </p>
      </div>
    </div>
  );
}

function LineFillPreview({ progress }: { progress: number }) {
  return (
    <div className="flex h-full flex-col justify-center px-5">
      <div className="mb-3 flex items-end justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-neutral-500">
          Loading result
        </span>
        <span className="text-xl font-extrabold leading-none text-gray-900 tabular-nums dark:text-neutral-50">
          {progress}
          <span className="text-xs text-gray-400 dark:text-neutral-500">%</span>
        </span>
      </div>
      <div className="relative h-[3px] rounded-full bg-gray-200 dark:bg-neutral-700/80">
        <div
          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-600 shadow dark:border-neutral-900 dark:bg-emerald-500 transition-all duration-500"
          style={{ left: `${progress}%` }}
        />
      </div>
      <div className="mt-3 flex justify-between text-[8px] font-medium text-gray-400 dark:text-neutral-500">
        <span>Start</span>
        <span>Halfway</span>
        <span>Complete</span>
      </div>
    </div>
  );
}

function CardStaggerPreview({ progress }: { progress: number }) {
  const cards = [
    { title: "Read", detail: "Core concept", tone: "bg-emerald-600 dark:bg-emerald-500" },
    { title: "Practice", detail: "Topic MCQs", tone: "bg-gray-900 dark:bg-neutral-100" },
    { title: "Revise", detail: "Weak points", tone: "bg-teal-500 dark:bg-teal-400" },
  ];
  return (
    <div className="flex h-full items-center justify-center gap-2.5 px-4">
      {cards.map((card, index) => {
        const visible = progress >= (index + 1) * 25;
        return (
          <div
            key={card.title}
            className="w-[31%] rounded-xl border border-gray-200 bg-white p-2.5 shadow-sm dark:border-neutral-700/70 dark:bg-neutral-800/70 dark:shadow-none transition-all duration-500"
            style={{
              opacity: visible ? 1 : 0.28,
              transform: visible
                ? `translateY(${index * -4}px)`
                : "translateY(14px)",
              transitionDelay: `${index * 90}ms`,
            }}
          >
            <span className={`block h-1.5 w-7 rounded-full ${card.tone}`} />
            <p className="mt-2.5 truncate text-[11px] font-bold text-gray-900 dark:text-neutral-100">
              {card.title}
            </p>
            <p className="mt-0.5 truncate text-[8px] text-gray-400 dark:text-neutral-500">
              {card.detail}
            </p>
            <div className="mt-2.5 space-y-1" aria-hidden="true">
              <span className="block h-1 rounded bg-gray-200 dark:bg-neutral-700/80" />
              <span className="block h-1 w-2/3 rounded bg-gray-200 dark:bg-neutral-700/80" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Preview({
  kind,
  progress,
}: {
  kind: ProgressKind;
  progress: number;
}) {
  switch (kind) {
    case "timeline-bar":
      return <TimelineBarPreview progress={progress} />;
    case "dotted-timeline":
      return <DottedTimelinePreview progress={progress} />;
    case "step-dots":
      return <StepDotsPreview progress={progress} />;
    case "counter":
      return <CounterPreview progress={progress} />;
    case "ring":
      return <RingPreview progress={progress} />;
    case "line-fill":
      return <LineFillPreview progress={progress} />;
    case "card-stagger":
      return <CardStaggerPreview progress={progress} />;
  }
}

export default function ProgressPanel({
  onAdd,
}: {
  onAdd: (t: string) => void;
}) {
  const [progress, setProgress] = useState(68);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<ProgressKind | null>(null);

  const visibleElements = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return ELEMENTS;
    return ELEMENTS.filter((element) =>
      `${element.name} ${element.description} ${element.meta}`
        .toLowerCase()
        .includes(needle),
    );
  }, [query]);

  const handleAdd = (element: ProgressElement) => {
    onAdd(element.id);
    setAdded(element.id);
    window.setTimeout(() => {
      setAdded((current) => (current === element.id ? null : current));
    }, 1400);
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-[#f7f7f5] text-gray-900 dark:bg-neutral-950 dark:text-neutral-100">
      <style>{`
        @keyframes pp-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(5, 150, 105, 0.28); }
          50% { box-shadow: 0 0 0 6px rgba(5, 150, 105, 0); }
        }
        .pp-pulse { animation: pp-pulse 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .pp-pulse { animation: none; } }
      `}</style>

      <header className="border-b border-gray-200 bg-white px-4 dark:border-neutral-800 dark:bg-neutral-900 pb-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Progress Elements
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-neutral-400">
              Show progress, steps and results clearly on screen.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
            {ELEMENTS.length} elements
          </span>
        </div>

        <label className="mt-4 block">
          <span className="sr-only">Search progress elements</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search progress elements"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/10 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:border-emerald-500 dark:focus:bg-neutral-900 dark:focus:ring-emerald-500/15"
          />
        </label>

        <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-3 dark:border-neutral-800 dark:bg-neutral-800/50">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="progress-preview" className="font-semibold">
              Preview progress
            </label>
            <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {progress}%
            </span>
          </div>
          <input
            id="progress-preview"
            type="range"
            min={0}
            max={100}
            step={1}
            value={progress}
            onChange={(event) => setProgress(clamp(Number(event.target.value)))}
            className="mt-2.5 w-full cursor-pointer accent-emerald-600 dark:accent-emerald-500"
            aria-label="Preview progress percentage"
          />
          <div className="mt-1 flex justify-between text-[10px] font-medium text-gray-400 dark:text-neutral-500">
            <span>0%</span>
            <span>Drag to test every preview</span>
            <span>100%</span>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {visibleElements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white dark:border-neutral-700 dark:bg-neutral-900 px-4 py-10 text-center">
            <p className="text-sm font-semibold">No element found</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
              Try “timeline”, “ring” or “counter”.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-4 rounded-lg bg-gray-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300 dark:focus-visible:ring-offset-neutral-900"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {visibleElements.map((element) => (
              <article
                key={element.id}
                className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition hover:border-gray-300 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none dark:hover:border-neutral-700"
              >
                <div className="h-[118px] border-b border-gray-100 bg-[#fbfbfa] dark:border-neutral-800 dark:bg-neutral-800/40">
                  <Preview kind={element.id} progress={progress} />
                </div>
                <div className="flex items-start gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold">{element.name}</h3>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {element.meta}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-neutral-400">
                      {element.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(element)}
                    aria-label={`Add ${element.name}`}
                    className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 active:scale-95 dark:focus-visible:ring-offset-neutral-900 ${
                      added === element.id
                        ? "bg-emerald-600 dark:bg-emerald-500"
                        : "bg-gray-900 hover:bg-emerald-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-emerald-500 dark:hover:text-white"
                    }`}
                  >
                    {added === element.id ? "Added" : "Add"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
