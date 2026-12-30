import { useEffect, useState } from "react";
import { GRAPHICS_LIBRARY } from "../lib/graphicsLibrary";

interface GraphicsPanelProps {
  onAdd: (title: string) => void;
  setLayout: (l: string) => void;
}

type PreviewKind =
  | "cream-card"
  | "orange-pill"
  | "subject-cards"
  | "counter"
  | "progress-dots"
  | "timeline-progress"
  | "ring";

interface GraphicTemplate {
  id: string;
  title: string;
  layout: string;
  tag: string;
  description: string;
  preview: PreviewKind;
}

const TEMPLATES: GraphicTemplate[] = [
  {
    id: "cream-card",
    title: "Cream Info Card",
    layout: "cream-card",
    tag: "Card",
    description: "Soft cream card that slides in with a headline and lines.",
    preview: "cream-card",
  },
  {
    id: "orange-pill",
    title: "Orange Pill Badge",
    layout: "orange-pill",
    tag: "Badge",
    description: "Bold orange pill for hooks, marks and key highlights.",
    preview: "orange-pill",
  },
  {
    id: "subject-cards",
    title: "Subject Cards",
    layout: "subject-cards",
    tag: "Subjects",
    description: "Biology, Chemistry and Physics cards in a staggered row.",
    preview: "subject-cards",
  },
  {
    id: "counter",
    title: "Animated Counter",
    layout: "counter",
    tag: "Number",
    description: "Counting number for totals, marks and rankings.",
    preview: "counter",
  },
  {
    id: "progress-dots",
    title: "Progress Dots",
    layout: "progress-dots",
    tag: "Steps",
    description: "Step dots that fill as the lesson moves forward.",
    preview: "progress-dots",
  },
  {
    id: "timeline-progress",
    title: "Timeline Progress",
    layout: "timeline-progress",
    tag: "Timeline",
    description: "Progress bar with a moving playhead and time labels.",
    preview: "timeline-progress",
  },
  {
    id: "ring",
    title: "Progress Ring",
    layout: "ring",
    tag: "Ring",
    description: "Circular ring for percent complete and scores.",
    preview: "ring",
  },
];

const SUBJECTS = [
  { name: "Biology", short: "BIO", color: "#16a34a", soft: "#dcfce7" },
  { name: "Chemistry", short: "CHE", color: "#ea580c", soft: "#ffedd5" },
  { name: "Physics", short: "PHY", color: "#2563eb", soft: "#dbeafe" },
];

function useLoopingCounter(max: number, stepMs: number): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setValue((current) => (current >= max ? 0 : current + 1));
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [max, stepMs]);

  return value;
}

function CreamCardPreview() {
  return (
    <div className="relative h-full w-full">
      <div className="gp-slide absolute left-5 top-4 h-16 w-32 rotate-[-4deg] rounded-xl bg-[#fde9c8] shadow-sm" />
      <div className="gp-slide-late absolute left-8 top-3 h-16 w-32 rounded-xl border border-amber-200 bg-[#fff7e6] p-3 shadow-md">
        <div className="h-2 w-16 rounded-full bg-neutral-800" />
        <div className="mt-2 h-1.5 w-24 rounded-full bg-neutral-300" />
        <div className="mt-1.5 h-1.5 w-20 rounded-full bg-neutral-300" />
        <div className="mt-2.5 inline-block rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
          Key point
        </div>
      </div>
    </div>
  );
}

function OrangePillPreview() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5">
      <span className="gp-pop rounded-full bg-orange-500 px-4 py-1.5 text-sm font-extrabold tracking-wide text-white shadow-lg shadow-orange-500/30">
        মাত্র ২ মার্ক
      </span>
      <span className="gp-pop-late rounded-full border border-orange-300 bg-[#fff7e6] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-orange-600">
        Most important
      </span>
    </div>
  );
}

function SubjectCardsPreview() {
  return (
    <div className="flex h-full w-full items-center justify-center gap-2 px-3">
      {SUBJECTS.map((subject, index) => (
        <div
          key={subject.name}
          className="gp-rise w-[30%] rounded-xl border border-neutral-200 bg-white dark:bg-[#14161A] p-2 text-center shadow-sm"
          style={{ animationDelay: `${index * 0.18}s` }}
        >
          <div
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[9px] font-extrabold"
            style={{ backgroundColor: subject.soft, color: subject.color }}
          >
            {subject.short}
          </div>
          <p className="mt-1.5 truncate text-[10px] font-bold text-neutral-800">
            {subject.name}
          </p>
          <div
            className="mx-auto mt-1 h-1 w-8 rounded-full"
            style={{ backgroundColor: subject.color }}
          />
        </div>
      ))}
    </div>
  );
}

function CounterPreview() {
  const value = useLoopingCounter(100, 45);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <span className="text-4xl font-extrabold tabular-nums tracking-tight text-neutral-900">
        {String(value).padStart(2, "0")}
        <span className="text-orange-500">+</span>
      </span>
      <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
        MCQs solved
      </span>
    </div>
  );
}

function ProgressDotsPreview() {
  const active = useLoopingCounter(4, 650);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3">
      <div className="flex items-center gap-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <span
            key={index}
            className={`h-2.5 rounded-full transition-all duration-500 ${
              index === active
                ? "w-8 bg-orange-500"
                : index < active
                  ? "w-2.5 bg-neutral-800"
                  : "w-2.5 bg-neutral-300"
            }`}
          />
        ))}
      </div>
      <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
        Step {active + 1} of 5
      </span>
    </div>
  );
}

function TimelineProgressPreview() {
  return (
    <div className="flex h-full w-full flex-col justify-center px-5">
      <div className="relative h-2 overflow-visible rounded-full bg-neutral-200">
        <div className="gp-fill h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" />
        <span className="gp-playhead absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-white bg-orange-500 shadow" />
      </div>
      <div className="mt-2.5 flex items-center justify-between text-[10px] font-semibold tabular-nums text-neutral-500">
        <span>0:00</span>
        <span className="rounded-full bg-[#fff7e6] px-2 py-0.5 font-bold text-orange-600">
          Chapter 3
        </span>
        <span>0:30</span>
      </div>
    </div>
  );
}

function RingPreview() {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <svg
        viewBox="0 0 80 80"
        className="h-20 w-20 -rotate-90"
        role="img"
        aria-label="Progress ring preview"
      >
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="8"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#f97316"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          className="gp-ring"
          style={{ ["--gp-circumference" as string]: circumference }}
        />
      </svg>
      <span className="absolute text-base font-extrabold tabular-nums text-neutral-900">
        75%
      </span>
    </div>
  );
}

function Preview({ kind }: { kind: PreviewKind }) {
  switch (kind) {
    case "cream-card":
      return <CreamCardPreview />;
    case "orange-pill":
      return <OrangePillPreview />;
    case "subject-cards":
      return <SubjectCardsPreview />;
    case "counter":
      return <CounterPreview />;
    case "progress-dots":
      return <ProgressDotsPreview />;
    case "timeline-progress":
      return <TimelineProgressPreview />;
    case "ring":
      return <RingPreview />;
    default:
      return null;
  }
}

export default function GraphicsPanel({ onAdd, setLayout }: GraphicsPanelProps) {
  const [gq,setGq]=useState(''); const [gcat,setGcat]=useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addedTitle, setAddedTitle] = useState<string | null>(null);

  const handleAdd = (template: GraphicTemplate) => {
    onAdd(template.title);
    setLayout(template.layout);
    setSelectedId(template.id);
    setAddedTitle(template.title);
  };

  const handleLayout = (template: GraphicTemplate) => {
    setLayout(template.layout);
    setSelectedId(template.id);
  };

  return (
    <section className="w-full bg-neutral-50 p-4 text-neutral-900">
      <style>{`
        @keyframes gp-slide { 0% { transform: translateX(-10px) rotate(-4deg); opacity: .4; } 50% { transform: translateX(4px) rotate(-4deg); opacity: 1; } 100% { transform: translateX(-10px) rotate(-4deg); opacity: .4; } }
        @keyframes gp-slide-late { 0% { transform: translateX(10px); opacity: .5; } 50% { transform: translateX(0); opacity: 1; } 100% { transform: translateX(10px); opacity: .5; } }
        @keyframes gp-pop { 0%, 100% { transform: scale(.94); } 50% { transform: scale(1.05); } }
        @keyframes gp-rise { 0%, 100% { transform: translateY(5px); } 50% { transform: translateY(-4px); } }
        @keyframes gp-fill { 0% { width: 6%; } 55% { width: 72%; } 100% { width: 6%; } }
        @keyframes gp-playhead { 0% { left: 4%; } 55% { left: 70%; } 100% { left: 4%; } }
        @keyframes gp-ring { 0% { stroke-dashoffset: var(--gp-circumference); } 55%, 100% { stroke-dashoffset: calc(var(--gp-circumference) * .25); } }
        .gp-slide { animation: gp-slide 3.2s ease-in-out infinite; }
        .gp-slide-late { animation: gp-slide-late 3.2s ease-in-out infinite; }
        .gp-pop { animation: gp-pop 2.2s ease-in-out infinite; }
        .gp-pop-late { animation: gp-pop 2.2s ease-in-out .35s infinite; }
        .gp-rise { animation: gp-rise 2.6s ease-in-out infinite; }
        .gp-fill { animation: gp-fill 3.6s ease-in-out infinite; }
        .gp-playhead { animation: gp-playhead 3.6s ease-in-out infinite; }
        .gp-ring { animation: gp-ring 3.2s ease-in-out infinite alternate; }
      `}</style>

      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold tracking-tight">
            Motion Graphics
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">
            Add a graphic to the timeline, or apply its layout only.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
          {TEMPLATES.length} styles
        </span>
      </header>

      {addedTitle ? (
        <p
          role="status"
          className="mb-3 rounded-xl border border-orange-200 bg-[#fff7e6] px-3 py-2 text-xs font-semibold text-orange-700"
        >
          Added: {addedTitle}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEMPLATES.map((template) => {
          const isSelected = selectedId === template.id;
          return (
            <article
              key={template.id}
              className={`overflow-hidden rounded-2xl border bg-white dark:bg-[#14161A] shadow-sm transition ${
                isSelected
                  ? "border-orange-400 ring-2 ring-orange-200"
                  : "border-neutral-200 hover:border-orange-300"
              }`}
            >
              <div className="relative h-28 bg-[#fffaf0]">
                <Preview kind={template.preview} />
                <span className="absolute right-2 top-2 rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-white">
                  {template.tag}
                </span>
              </div>

              <div className="p-3">
                <h3 className="text-sm font-bold text-neutral-900">
                  {template.title}
                </h3>
                <p className="mt-1 min-h-8 text-xs leading-relaxed text-neutral-500">
                  {template.description}
                </p>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdd(template)}
                    className="flex-1 rounded-full bg-orange-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 active:scale-[0.98]"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLayout(template)}
                    aria-pressed={isSelected}
                    className="flex-1 rounded-full border border-neutral-300 bg-[#fff7e6] px-3 py-2 text-xs font-bold text-neutral-800 transition hover:border-orange-400 hover:text-orange-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 active:scale-[0.98]"
                  >
                    Set Layout
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div className="mt-5 border-t border-neutral-200 pt-4">
        <h3 className="text-sm font-bold text-neutral-900">Cards / Icons / Animations · কার্ড আইকন অ্যানিমেশন</h3>
        <p className="mt-0.5 text-xs text-neutral-500">{GRAPHICS_LIBRARY.length} ready item — one-tap add, playhead-e boshe, click kore edit.</p>
        <input value={gq} onChange={e=>setGq(e.target.value)} placeholder="Search খুঁজুন — card, icon, pop…" className="mt-2 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3 text-sm" aria-label="Search graphics" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['all',...Array.from(new Set(GRAPHICS_LIBRARY.map(i=>i.category)))].map(c=>(
            <button key={c} type="button" onClick={()=>setGcat(c)} aria-pressed={gcat===c} className={`min-h-[36px] rounded-full px-3 text-xs font-bold ${gcat===c?'bg-[#FF8A50] text-[#20140D]':'bg-neutral-100 text-neutral-600'}`}>{c==='all'?'সব':c}</button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {GRAPHICS_LIBRARY.filter(i=>(gcat==='all'||i.category===gcat)&&(`${i.title} ${i.bn} ${i.anim}`.toLowerCase().includes(gq.toLowerCase()))).map(item=>(
            <button key={item.id} type="button" title={`${item.title} · ${item.anim} · SFX ${item.sfx}`}
              onClick={()=>{onAdd(item.bn==='অ্যানিমেশন'?item.title:item.title);window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title:item.kind==='icon'?item.title:item.bn,glyph:item.glyph||'✦',anim:item.anim,sfx:item.sfx}}))}}
              className="min-h-[72px] rounded-xl border border-neutral-200 bg-white p-2 text-center transition hover:border-[#FF8A50]">
              <span className="block text-xl font-extrabold text-[#FF8A50]">{item.glyph||'▣'}</span>
              <span className="mt-1 block truncate text-[11px] font-bold text-neutral-800">{item.title}</span>
              <span className="block truncate text-[10px] text-neutral-400">{item.bn} · {item.anim}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
