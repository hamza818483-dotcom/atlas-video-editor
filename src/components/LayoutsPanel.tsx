export type LayoutId =
  | "full-speaker"
  | "mobile-tab-zoom-out"
  | "left-square-right-content"
  | "cream-motion-cards"
  | "speaker-stock-split"
  | "closing-lower-third";

export interface LayoutsPanelProps {
  layout: string;
  setLayout: (layout: string) => void;
}

interface LayoutOption {
  id: LayoutId;
  name: string;
  use: string;
  ref: string;
}

const LAYOUTS: LayoutOption[] = [
  { id: "full-speaker", name: "Full Speaker · পুরো ভিডিও", use: "Hook, direct talk, Sabbir punch", ref: "Sabbir / CutMaster" },
  { id: "mobile-tab-zoom-out", name: "Mobile Layer Frame", use: "Phone frame-e zoom-out reveal", ref: "Hero+stock ref" },
  { id: "left-square-right-content", name: "Left Square + Right Text", use: "Bam choto square, dan icon/text/box", ref: "Hero+stock ref" },
  { id: "cream-motion-cards", name: "Cream Motion Cards", use: "Point card-e, soft cream bg", ref: "CutMaster Studio" },
  { id: "speaker-stock-split", name: "Speaker + Stock Split", use: "Upor stock, niche speaker", ref: "Hero+stock" },
  { id: "closing-lower-third", name: "Closing Lower-Third", use: "Name/title/logo final line", ref: "ATLAS closing" },
];

/** Simple speaker silhouette built from two CSS shapes. */
function Speaker({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center ${className}`} aria-hidden="true">
      <div className="h-[38%] aspect-square shrink-0 rounded-full bg-slate-200 ring-2 ring-white/70" />
      <div className="mt-[6%] h-[56%] w-full rounded-t-full bg-slate-900/85" />
    </div>
  );
}

function TextLines({ dark = false, widths = ["w-full", "w-3/4"] }: { dark?: boolean; widths?: string[] }) {
  return (
    <div className="space-y-1" aria-hidden="true">
      {widths.map((width, index) => (
        <div
          key={index}
          className={`h-1 rounded-full ${width} ${dark ? "bg-slate-700/70" : "bg-white dark:bg-[#14161A]/85"}`}
        />
      ))}
    </div>
  );
}

function SubtitleBars() {
  return (
    <div className="absolute inset-x-3 bottom-3 space-y-1" aria-hidden="true">
      <div className="mx-auto h-1.5 w-4/5 rounded-full bg-white dark:bg-[#14161A]" />
      <div className="mx-auto h-1.5 w-3/5 rounded-full bg-emerald-400" />
    </div>
  );
}

function Diagram({ id }: { id: LayoutId }) {
  const frame =
    "relative aspect-[9/16] w-full overflow-hidden rounded-xl border border-slate-200";

  switch (id) {
    case "full-speaker":
      return (
        <div className={`${frame} bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900`}>
          <Speaker className="absolute inset-x-5 top-6 bottom-10" />
          <SubtitleBars />
        </div>
      );

    case "mobile-tab-zoom-out":
      return (
        <div className={`${frame} bg-[#f3ead8]`}>
          {/* Zoom-out corner guides */}
          <div className="absolute left-2 top-2 h-3 w-3 border-l-2 border-t-2 border-[#FF8A50]" aria-hidden="true" />
          <div className="absolute right-2 top-2 h-3 w-3 border-r-2 border-t-2 border-[#FF8A50]" aria-hidden="true" />
          <div className="absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 border-[#FF8A50]" aria-hidden="true" />
          <div className="absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-[#FF8A50]" aria-hidden="true" />
          {/* Device */}
          <div className="absolute inset-x-5 top-8 bottom-10 rounded-[1.1rem] border-[3px] border-slate-900 bg-gradient-to-b from-slate-500 to-slate-800 shadow-lg">
            <div className="mx-auto mt-1.5 h-1 w-6 rounded-full bg-slate-900" aria-hidden="true" />
            <Speaker className="absolute inset-x-3 top-5 bottom-7" />
            <div className="absolute inset-x-3 bottom-2.5 space-y-1" aria-hidden="true">
              <div className="mx-auto h-1 w-4/5 rounded-full bg-white dark:bg-[#14161A]" />
              <div className="mx-auto h-1 w-3/5 rounded-full bg-emerald-400" />
            </div>
          </div>
          <div className="absolute bottom-3 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-slate-400" aria-hidden="true" />
        </div>
      );

    case "left-square-right-content":
      return (
        <div className={`${frame} bg-slate-100`}>
          <div className="absolute inset-x-2.5 top-7 flex items-stretch gap-2">
            {/* Left square speaker */}
            <div className="relative aspect-square w-[46%] shrink-0 overflow-hidden rounded-lg bg-gradient-to-b from-slate-500 to-slate-800">
              <Speaker className="absolute inset-x-2.5 top-2 bottom-0" />
            </div>
            {/* Right icon / box / text */}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF8A50]" aria-hidden="true">
                <div className="h-2.5 w-2.5 rounded-[3px] border-2 border-white" />
              </div>
              <div className="rounded-md border border-[#FF8A50]/50 bg-emerald-50 px-1.5 py-1.5">
                <TextLines dark widths={["w-full", "w-2/3"]} />
              </div>
              <div className="px-0.5 pt-0.5">
                <TextLines dark widths={["w-full", "w-5/6", "w-1/2"]} />
              </div>
            </div>
          </div>
          <div className="absolute inset-x-3 bottom-4 rounded-lg bg-slate-900 px-2 py-2">
            <TextLines widths={["w-full", "w-3/5"]} />
          </div>
        </div>
      );

    case "cream-motion-cards":
      return (
        <div className={`${frame} bg-[#fff6e3]`}>
          <div className="absolute left-3 right-6 top-6 rotate-[-3deg] rounded-lg bg-white dark:bg-[#14161A] p-2 shadow-md ring-1 ring-amber-100">
            <div className="mb-1.5 h-2 w-2 rounded-full bg-[#FF8A50]" aria-hidden="true" />
            <TextLines dark widths={["w-full", "w-3/4"]} />
          </div>
          <div className="absolute left-6 right-3 top-[38%] rotate-[2deg] rounded-lg bg-slate-900 p-2 shadow-md">
            <div className="mb-1.5 h-2 w-2 rounded-full bg-amber-300" aria-hidden="true" />
            <TextLines widths={["w-full", "w-2/3"]} />
          </div>
          <div className="absolute bottom-9 left-3 right-8 rotate-[-1.5deg] rounded-lg bg-white dark:bg-[#14161A] p-2 shadow-md ring-1 ring-amber-100">
            <TextLines dark widths={["w-5/6", "w-1/2"]} />
          </div>
          {/* Small speaker badge */}
          <div className="absolute bottom-2.5 right-2.5 h-9 w-9 overflow-hidden rounded-full bg-gradient-to-b from-slate-500 to-slate-800 ring-2 ring-white">
            <Speaker className="absolute inset-x-1.5 top-1 bottom-0" />
          </div>
        </div>
      );

    case "speaker-stock-split":
      return (
        <div className={`${frame} bg-slate-900`}>
          {/* Stock footage half */}
          <div className="absolute inset-x-0 top-0 h-[46%] overflow-hidden bg-gradient-to-b from-sky-300 to-emerald-200">
            <div className="absolute right-3 top-3 h-5 w-5 rounded-full bg-amber-300" aria-hidden="true" />
            <div
              className="absolute -left-3 bottom-0 h-12 w-20 bg-emerald-700/70 [clip-path:polygon(0_100%,55%_0,100%_100%)]"
              aria-hidden="true"
            />
            <div
              className="absolute -right-2 bottom-0 h-9 w-16 bg-emerald-800/70 [clip-path:polygon(0_100%,45%_0,100%_100%)]"
              aria-hidden="true"
            />
            <span className="absolute left-2 top-2 rounded bg-slate-900/70 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white">
              Stock
            </span>
          </div>
          <div className="absolute inset-x-0 top-[46%] h-0.5 bg-emerald-500" aria-hidden="true" />
          {/* Speaker half */}
          <div className="absolute inset-x-0 bottom-0 top-[46%] bg-gradient-to-b from-slate-600 to-slate-900">
            <Speaker className="absolute inset-x-8 top-2 bottom-8" />
          </div>
          <SubtitleBars />
        </div>
      );

    case "closing-lower-third":
      return (
        <div className={`${frame} bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900`}>
          <Speaker className="absolute inset-x-6 top-5 bottom-20" />
          {/* Lower-third bar */}
          <div className="absolute inset-x-0 bottom-8 flex items-center gap-2 bg-white dark:bg-[#14161A]/95 py-2 pl-3 pr-2 shadow-lg">
            <div className="h-7 w-1 shrink-0 rounded-full bg-[#FF8A50]" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-1.5 w-4/5 rounded-full bg-slate-900" aria-hidden="true" />
              <div className="h-1 w-3/5 rounded-full bg-slate-400" aria-hidden="true" />
            </div>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[9px] font-extrabold tracking-wide text-white">
              A
            </div>
          </div>
          <div className="absolute inset-x-4 bottom-3">
            <TextLines widths={["w-full"]} />
          </div>
        </div>
      );
  }
}

const ALIAS: Record<string, LayoutId> = {
  full: "full-speaker", "mobile-tab": "mobile-tab-zoom-out",
  "left-square-right-panel": "left-square-right-content", "cream-cards": "cream-motion-cards",
};
export default function LayoutsPanel({ layout, setLayout }: LayoutsPanelProps) {
  const current: LayoutId = (LAYOUTS.some((o) => o.id === layout) ? layout : ALIAS[layout] || "full-speaker") as LayoutId;
  const selected = LAYOUTS.find((option) => option.id === current);

  return (
    <section className="card p-4" aria-label="Layouts">
      <div className="mb-1 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold text-ink-primary">Layouts · লেআউট সিস্টেম</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Reference style onujayi scene sajan — tap korlei preview-te boshe.
          </p>
        </div>
        {selected ? (
          <span className="shrink-0 rounded-control bg-surface-raised px-2 py-1 text-[11px] font-medium text-accent-ink">
            {selected.name}
          </span>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Choose a layout">
        {LAYOUTS.map((option) => {
          const isSelected = option.id === current;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setLayout(option.id)}
              aria-pressed={isSelected}
              title={option.name}
              className={`group min-w-0 rounded-control border bg-surface-raised p-2 text-left transition-colors duration-150 ${
                isSelected
                  ? "border-accent ring-1 ring-accent"
                  : "border-border-subtle hover:border-border-strong hover:bg-surface-hover"
              }`}
            >
              <Diagram id={option.id} />
              <span className="mt-2 flex items-start justify-between gap-1.5 px-0.5">
                <span className="min-w-0">
                  <span
                    className={`block text-xs font-bold leading-tight ${
                      isSelected ? "text-accent-ink" : "text-ink-primary"
                    }`}
                  >
                    {option.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-ink-secondary">
                    {option.use}
                  </span>
                  <span className="mt-1 inline-block rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-[#FF8A50]">{option.ref}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    isSelected
                      ? "border-accent bg-accent"
                      : "border-border-strong bg-surface-raised group-hover:border-accent"
                  }`}
                >
                  {isSelected ? (
                    <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 text-ink-accent" fill="none">
                      <path
                        d="M1.5 5.5 4 8 8.5 2"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
