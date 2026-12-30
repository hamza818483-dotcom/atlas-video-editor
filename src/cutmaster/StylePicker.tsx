import { useState } from 'react';

type StyleDef = {
  id: string;
  name: string;
  desc: string;
  bg: string;
  fg: string;
  accent: string;
  sub: string;
  hero: string;
  radius: number;
  glow: boolean;
};

/** ATLAS CutMaster house styles — all free, all ours. No paid/locked tiers. */
const STYLES: StyleDef[] = [
  {
    id: 'reel',
    name: 'Reel',
    desc: 'Dark stage, purple word-box subtitle',
    bg: '#141014',
    fg: '#FFFFFF',
    accent: '#793CD5',
    sub: 'মাত্র ২ মার্ক',
    hero: 'Reel',
    radius: 6,
    glow: false,
  },
  {
    id: 'gold',
    name: 'Gold',
    desc: 'Black glass, gold pill headline',
    bg: '#0E0D0B',
    fg: '#F5E7C6',
    accent: '#D9A441',
    sub: 'মাত্র ২ মার্ক',
    hero: 'Gold',
    radius: 999,
    glow: false,
  },
  {
    id: 'lime',
    name: 'Lime',
    desc: 'Deep green, lime accent bars',
    bg: '#0C1A12',
    fg: '#F2F7EE',
    accent: '#A3E635',
    sub: 'মাত্র ২ মার্ক',
    hero: 'Lime',
    radius: 4,
    glow: false,
  },
  {
    id: 'neon',
    name: 'Neon',
    desc: 'Midnight blue, neon cyan glow',
    bg: '#070B1E',
    fg: '#EAF6FF',
    accent: '#22D3EE',
    sub: 'মাত্র ২ মার্ক',
    hero: 'Neon',
    radius: 8,
    glow: true,
  },
  {
    id: 'studio',
    name: 'Studio',
    desc: 'Clean light card, orange accent',
    bg: '#F4F4F5',
    fg: '#17181C',
    accent: '#FF8A50',
    sub: 'মাত্র ২ মার্ক',
    hero: 'Studio',
    radius: 6,
    glow: false,
  },
];

const STORAGE_KEY = 'atlas-cm-style';

function loadSelected(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && STYLES.some((s) => s.id === saved)) return saved;
  } catch {
    /* storage unavailable — fall through to default */
  }
  return STYLES[0].id;
}

function Swatch({ style }: { style: StyleDef }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex aspect-[9/16] w-full max-w-[72px] flex-col items-center justify-end overflow-hidden px-1.5 pb-2"
      style={{ background: style.bg, borderRadius: 8 }}
    >
      <span
        className="absolute left-1/2 top-2 h-1 w-6 -translate-x-1/2"
        style={{
          background: style.accent,
          borderRadius: 999,
          boxShadow: style.glow ? `0 0 8px ${style.accent}` : undefined,
        }}
      />
      <span
        className="mb-1 text-center text-[13px] font-extrabold leading-none"
        style={{
          color: style.fg,
          textShadow: style.glow ? `0 0 10px ${style.accent}` : undefined,
        }}
      >
        {style.hero}
      </span>
      <span
        className="px-1.5 py-0.5 text-center text-[8px] font-bold leading-tight"
        style={{
          background: style.accent,
          color: style.id === 'studio' ? '#20140D' : '#FFFFFF',
          borderRadius: style.radius,
          boxShadow: style.glow ? `0 0 10px ${style.accent}` : undefined,
        }}
      >
        {style.sub}
      </span>
    </div>
  );
}

export default function StylePicker({
  onAdd,
}: {
  onAdd?: (t: string) => void;
}) {
  const [selected, setSelected] = useState<string>(loadSelected);
  const [applied, setApplied] = useState<string | null>(null);

  const select = (id: string) => {
    setSelected(id);
    setApplied(null);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage unavailable — selection still holds for this session */
    }
  };

  const current = STYLES.find((s) => s.id === selected) ?? STYLES[0];

  const apply = () => {
    onAdd?.(`Style: ${current.name}`);
    setApplied(current.id);
  };

  return (
    <section className="card p-3" aria-label="CutMaster styles">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="section-title">Styles</h3>
        <span className="chip">All free</span>
      </div>
      <p className="muted mb-3 text-xs">
        ATLAS CutMaster house styles. Pick one, then apply it to the timeline.
      </p>

      <div
        role="radiogroup"
        aria-label="Style"
        className="grid grid-cols-3 gap-2 sm:grid-cols-5"
      >
        {STYLES.map((style) => {
          const isSelected = style.id === selected;
          return (
            <button
              key={style.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => select(style.id)}
              className="flex flex-col items-center gap-1.5 p-2 text-center"
              style={{
                background: 'var(--surface2)',
                border: `2px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: 'var(--radius)',
              }}
            >
              <Swatch style={style} />
              <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                {style.name}
              </span>
              <span className="chip" style={{ minHeight: 18, fontSize: 10 }}>
                FREE
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="label">Selected</div>
          <div className="truncate text-[13px] font-semibold">
            {current.name}
            <span className="muted font-normal"> — {current.desc}</span>
          </div>
        </div>
        <button type="button" className="btn shrink-0" onClick={apply}>
          {applied === current.id ? 'Applied' : `Apply ${current.name}`}
        </button>
      </div>
    </section>
  );
}
