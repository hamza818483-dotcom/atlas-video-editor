export interface SceneTypesProps {
  onAdd?: (t: string) => void;
}

export interface SceneType {
  id: string;
  name: string;
  use: string;
}

export const SCENE_TYPES: SceneType[] = [
  { id: "message", name: "Message", use: "Chat bubbles appear one by one" },
  { id: "fullscreen", name: "Fullscreen", use: "One big line fills the screen" },
  { id: "number", name: "Number", use: "A stat counts up, large and bold" },
  { id: "steps", name: "Steps", use: "Numbered steps reveal in order" },
  { id: "chart", name: "Chart", use: "Bars grow to compare values" },
  { id: "icon", name: "Icon", use: "One icon pops in with a label" },
  { id: "right-wrong", name: "Right / Wrong", use: "Correct vs incorrect side by side" },
  { id: "switch", name: "Switch", use: "A toggle flips on or off" },
  { id: "write-send", name: "Write & Send", use: "Text types in, then sends" },
  { id: "list", name: "List", use: "Checklist rows tick in" },
  { id: "ticket", name: "Ticket", use: "A ticket stub slides in" },
];

function Bars({ widths, tone = "bg-slate-400" }: { widths: string[]; tone?: string }) {
  return (
    <div className="space-y-1" aria-hidden="true">
      {widths.map((w, i) => (
        <div key={i} className={`h-1 rounded-full ${w} ${tone}`} />
      ))}
    </div>
  );
}

function Check({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}

function Cross({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}

function Preview({ id }: { id: string }) {
  const frame =
    "relative aspect-[4/5] w-full overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface2)] p-2.5";

  switch (id) {
    case "message":
      return (
        <div className={frame} aria-hidden="true">
          <div className="w-3/4 rounded-lg rounded-bl-sm bg-[var(--surface)] p-1.5 shadow-sm">
            <Bars widths={["w-full", "w-2/3"]} />
          </div>
          <div className="ml-auto mt-1.5 w-2/3 rounded-lg rounded-br-sm bg-[#FF8A50] p-1.5">
            <Bars widths={["w-full", "w-1/2"]} tone="bg-white/85" />
          </div>
          <div className="mt-1.5 flex gap-1 pl-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1 w-1 rounded-full bg-slate-400" />
            ))}
          </div>
        </div>
      );

    case "fullscreen":
      return (
        <div className={`${frame} flex flex-col items-center justify-center gap-1.5 bg-slate-900`} aria-hidden="true">
          <div className="h-2 w-4/5 rounded-full bg-white" />
          <div className="h-2 w-3/5 rounded-full bg-[#FF8A50]" />
          <div className="h-2 w-2/3 rounded-full bg-white" />
          <div className="mt-1 h-1 w-1/3 rounded-full bg-white/40" />
        </div>
      );

    case "number":
      return (
        <div className={`${frame} flex flex-col items-center justify-center`} aria-hidden="true">
          <span className="text-3xl font-extrabold leading-none tracking-tight text-[var(--text)]">
            42<span className="text-[#FF8A50]">%</span>
          </span>
          <div className="mt-2 h-1 w-1/2 rounded-full bg-slate-400" />
          <div className="mt-1 h-1 w-1/3 rounded-full bg-slate-300" />
        </div>
      );

    case "steps":
      return (
        <div className={frame} aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="relative flex items-start gap-1.5 pb-2 last:pb-0">
              {n < 3 && <span className="absolute left-[7px] top-4 h-3 w-px bg-slate-300" />}
              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#FF8A50] text-[8px] font-bold text-[#20140D]">
                {n}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <Bars widths={[n === 2 ? "w-3/4" : "w-full"]} />
              </div>
            </div>
          ))}
        </div>
      );

    case "chart":
      return (
        <div className={`${frame} flex items-end justify-center gap-2 pb-4`} aria-hidden="true">
          {["h-1/4 bg-slate-300", "h-2/5 bg-slate-400", "h-3/5 bg-slate-500", "h-4/5 bg-[#FF8A50]"].map(
            (cls, i) => (
              <div key={i} className={`w-3.5 rounded-t-sm ${cls}`} />
            ),
          )}
          <div className="absolute inset-x-2.5 bottom-3 h-px bg-slate-300" />
        </div>
      );

    case "icon":
      return (
        <div className={`${frame} flex flex-col items-center justify-center gap-2`} aria-hidden="true">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF8A50] text-[#20140D]">
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
              <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9L12 2.5z" />
            </svg>
          </span>
          <div className="h-1.5 w-1/2 rounded-full bg-slate-500" />
          <div className="h-1 w-1/3 rounded-full bg-slate-300" />
        </div>
      );

    case "right-wrong":
      return (
        <div className={`${frame} grid grid-cols-2 gap-1.5`} aria-hidden="true">
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-md bg-emerald-500/15 text-emerald-600">
            <Check className="h-5 w-5" />
            <div className="h-1 w-2/3 rounded-full bg-emerald-500/60" />
          </div>
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-md bg-red-500/15 text-red-500">
            <Cross className="h-5 w-5" />
            <div className="h-1 w-2/3 rounded-full bg-red-500/50" />
          </div>
        </div>
      );

    case "switch":
      return (
        <div className={`${frame} flex flex-col items-center justify-center gap-2.5`} aria-hidden="true">
          <div className="flex h-6 w-12 items-center rounded-full bg-emerald-500 px-0.5">
            <span className="ml-auto h-5 w-5 rounded-full bg-white shadow" />
          </div>
          <div className="flex h-6 w-12 items-center rounded-full bg-slate-300 px-0.5">
            <span className="h-5 w-5 rounded-full bg-white shadow" />
          </div>
          <div className="h-1 w-1/2 rounded-full bg-slate-400" />
        </div>
      );

    case "write-send":
      return (
        <div className={`${frame} flex flex-col justify-end`} aria-hidden="true">
          <div className="mb-auto ml-auto w-2/3 rounded-lg rounded-br-sm bg-[#FF8A50] p-1.5">
            <Bars widths={["w-full"]} tone="bg-white/85" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex h-6 flex-1 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-2">
              <div className="h-1 w-2/3 rounded-full bg-slate-400" />
              <span className="ml-0.5 h-2.5 w-px bg-slate-500" />
            </div>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF8A50] text-[#20140D]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </span>
          </div>
        </div>
      );

    case "list":
      return (
        <div className={`${frame} space-y-2`} aria-hidden="true">
          {[true, true, false].map((done, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span
                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] ${
                  done ? "bg-emerald-500 text-white" : "border border-slate-400 text-transparent"
                }`}
              >
                <Check className="h-2.5 w-2.5" />
              </span>
              <div className={`h-1 rounded-full ${i === 1 ? "w-1/2" : "w-3/4"} ${done ? "bg-slate-500" : "bg-slate-300"}`} />
            </div>
          ))}
        </div>
      );

    case "ticket":
      return (
        <div className={`${frame} flex items-center`} aria-hidden="true">
          <div className="relative flex w-full overflow-hidden rounded-md bg-[var(--surface)] shadow-sm">
            <div className="flex-1 space-y-1.5 p-2">
              <div className="h-1.5 w-3/4 rounded-full bg-slate-600" />
              <div className="h-1 w-1/2 rounded-full bg-slate-300" />
              <div className="h-1 w-2/3 rounded-full bg-slate-300" />
            </div>
            <div className="relative flex w-8 shrink-0 flex-col items-center justify-center gap-1 border-l border-dashed border-slate-300 bg-[#FF8A50]/15 py-2">
              <span className="absolute -left-[5px] -top-[5px] h-2.5 w-2.5 rounded-full bg-[var(--surface2)]" />
              <span className="absolute -bottom-[5px] -left-[5px] h-2.5 w-2.5 rounded-full bg-[var(--surface2)]" />
              <span className="text-[10px] font-extrabold leading-none text-[#FF8A50]">A1</span>
              <div className="flex gap-px">
                {[2, 1, 3, 1, 2].map((w, i) => (
                  <span key={i} className="h-3 bg-slate-600" style={{ width: w }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      );

    default:
      return <div className={frame} aria-hidden="true" />;
  }
}

export default function SceneTypes({ onAdd }: SceneTypesProps) {
  return (
    <section aria-label="Scene types">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="section-title">Scene Types</h3>
        <span className="muted text-[11px]">{SCENE_TYPES.length} scenes</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {SCENE_TYPES.map((scene) => (
          <article key={scene.id} className="card flex flex-col gap-2 p-2">
            <Preview id={scene.id} />
            <div className="min-w-0">
              <h4 className="truncate text-[13px] font-semibold leading-tight text-[var(--text)]">
                {scene.name}
              </h4>
              <p className="muted mt-0.5 text-[11px] leading-snug">{scene.use}</p>
            </div>
            <button
              type="button"
              onClick={() => onAdd?.(scene.id)}
              aria-label={`Add ${scene.name} scene`}
              className="btn2 mt-auto w-full"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Add
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
