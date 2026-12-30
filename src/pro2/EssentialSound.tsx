import { useMemo, useState } from 'react';

type Category = 'Dialogue' | 'Music' | 'SFX' | 'Ambience';

type Settings = {
  loudness: number; // LUFS target
  autoMatch: boolean;
  clarity: number; // 0-100
  deNoise: number; // 0-100
  deReverb: number; // 0-100
  deEss: number; // 0-100
  dynamics: number; // 0-100 compression amount
  eq: number[]; // 5 bands, dB -12..+12
  duckingOn: boolean;
  duckAmount: number; // dB 0-24
  duckSensitivity: number; // 0-100
  duckFade: number; // ms
};

const CATEGORIES: { id: Category; hint: string; color: string }[] = [
  { id: 'Dialogue', hint: 'Voice repair, clarity and loudness', color: '#4DA3FF' },
  { id: 'Music', hint: 'Auto-duck under dialogue', color: '#B388FF' },
  { id: 'SFX', hint: 'Impact, punch and presence', color: '#FF8A50' },
  { id: 'Ambience', hint: 'Room tone and background beds', color: '#4ADE80' },
];

const PRESETS: Record<Category, { name: string; settings: Partial<Settings> }[]> = {
  Dialogue: [
    { name: 'Balanced Voice', settings: { loudness: -16, clarity: 45, deNoise: 30, deReverb: 25, deEss: 35, dynamics: 40, eq: [-2, 1, 2, 3, 1] } },
    { name: 'Noisy Room', settings: { loudness: -16, clarity: 55, deNoise: 75, deReverb: 60, deEss: 40, dynamics: 50, eq: [-4, 0, 3, 4, 0] } },
    { name: 'Broadcast Voice', settings: { loudness: -23, clarity: 60, deNoise: 20, deReverb: 15, deEss: 45, dynamics: 65, eq: [-3, 2, 2, 4, 2] } },
  ],
  Music: [
    { name: 'Background Bed', settings: { loudness: -24, clarity: 20, deNoise: 0, deReverb: 0, deEss: 0, dynamics: 30, eq: [2, 1, -2, -1, 1], duckingOn: true, duckAmount: 12 } },
    { name: 'Full Mix', settings: { loudness: -14, clarity: 35, deNoise: 0, deReverb: 0, deEss: 10, dynamics: 45, eq: [3, 1, 0, 2, 3], duckingOn: false, duckAmount: 6 } },
    { name: 'Soft Underscore', settings: { loudness: -28, clarity: 10, deNoise: 0, deReverb: 0, deEss: 0, dynamics: 20, eq: [1, 0, -3, -2, 0], duckingOn: true, duckAmount: 16 } },
  ],
  SFX: [
    { name: 'Impact', settings: { loudness: -18, clarity: 50, deNoise: 10, deReverb: 20, deEss: 20, dynamics: 55, eq: [5, 2, 0, 3, 2], duckingOn: false, duckAmount: 4 } },
    { name: 'Subtle Foley', settings: { loudness: -26, clarity: 30, deNoise: 35, deReverb: 30, deEss: 25, dynamics: 25, eq: [-2, 0, 1, 2, 1], duckingOn: true, duckAmount: 8 } },
    { name: 'Whoosh', settings: { loudness: -20, clarity: 45, deNoise: 5, deReverb: 10, deEss: 30, dynamics: 40, eq: [-4, -1, 2, 5, 4], duckingOn: true, duckAmount: 10 } },
  ],
  Ambience: [
    { name: 'Room Tone', settings: { loudness: -32, clarity: 10, deNoise: 25, deReverb: 0, deEss: 15, dynamics: 15, eq: [-1, 0, -1, -2, -3], duckingOn: true, duckAmount: 6 } },
    { name: 'Outdoor Bed', settings: { loudness: -28, clarity: 15, deNoise: 20, deReverb: 0, deEss: 20, dynamics: 20, eq: [1, 0, -1, 0, -1], duckingOn: true, duckAmount: 8 } },
    { name: 'Crowd Wash', settings: { loudness: -26, clarity: 5, deNoise: 15, deReverb: 10, deEss: 35, dynamics: 35, eq: [0, 1, -2, -3, -2], duckingOn: true, duckAmount: 10 } },
  ],
};

const LOUDNESS_TARGETS = [
  { label: 'Broadcast', value: -23 },
  { label: 'Podcast', value: -16 },
  { label: 'Online / Social', value: -14 },
  { label: 'Cinema', value: -27 },
];

const EQ_BANDS = ['60 Hz', '250 Hz', '1 kHz', '4 kHz', '12 kHz'];

// Simulated measured loudness of the selected clip, per category.
const MEASURED: Record<Category, number> = {
  Dialogue: -21.4,
  Music: -11.8,
  SFX: -15.6,
  Ambience: -34.2,
};

const DEFAULTS: Settings = {
  loudness: -16,
  autoMatch: true,
  clarity: 45,
  deNoise: 30,
  deReverb: 25,
  deEss: 35,
  dynamics: 40,
  eq: [-2, 1, 2, 3, 1],
  duckingOn: true,
  duckAmount: 12,
  duckSensitivity: 60,
  duckFade: 350,
};

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className={`block ${disabled ? 'opacity-40' : ''}`}>
      <span className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-neutral-300">{label}</span>
        <span className="font-mono tabular-nums text-neutral-400">
          {value}
          {unit}
        </span>
      </span>
      <span className="relative block h-4">
        <span className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded bg-neutral-700" />
        <span
          className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded bg-[#FF8A50]"
          style={{ width: `${pct}%` }}
        />
        <input
          type="range"
          aria-label={label}
          className="absolute inset-0 h-4 w-full cursor-pointer appearance-none bg-transparent accent-[#FF8A50] disabled:cursor-not-allowed [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-neutral-100 [&::-webkit-slider-thumb]:shadow"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </span>
    </label>
  );
}

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="border-b border-[#26282E] px-3 py-3">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-[#FF8A50]' : 'bg-neutral-700'}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`}
      />
    </button>
  );
}

export default function EssentialSound({ onAdd }: { onAdd?: (t: string) => void }) {
  const [category, setCategory] = useState<Category>('Dialogue');
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [preset, setPreset] = useState<string>('Balanced Voice');
  const [applied, setApplied] = useState<string | null>(null);
  const [appliedSnapshot, setAppliedSnapshot] = useState<string>('');
  const [analyzed, setAnalyzed] = useState(false);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setS((prev) => ({ ...prev, [key]: value }));
    setPreset('');
  };

  const pickCategory = (c: Category) => {
    setCategory(c);
    setAnalyzed(false);
    const first = PRESETS[c][0];
    setS((prev) => ({ ...prev, ...first.settings, eq: first.settings.eq ? [...first.settings.eq] : prev.eq }));
    setPreset(first.name);
  };

  const applyPreset = (name: string, settings: Partial<Settings>) => {
    setS((prev) => ({ ...prev, ...settings, eq: settings.eq ? [...settings.eq] : prev.eq }));
    setPreset(name);
  };

  const measured = MEASURED[category];
  const gain = Math.round((s.loudness - measured) * 10) / 10;
  const snapshot = useMemo(() => JSON.stringify({ category, ...s }), [category, s]);
  const dirty = applied !== null && snapshot !== appliedSnapshot;

  // EQ curve points in a 260x72 viewBox; +12 dB at top, -12 dB at bottom.
  const eqPoints = s.eq.map((v, i) => `${26 + i * 52},${36 - v * 2.6}`).join(' ');
  const eqArea = `0,72 ${eqPoints} 260,72`;

  const summary = () =>
    `Essential Sound: ${category}${preset ? ` (${preset})` : ''} — ${s.loudness} LUFS${s.autoMatch ? ` auto-match (${gain >= 0 ? '+' : ''}${gain} dB)` : ''}, clarity ${s.clarity}%, de-noise ${s.deNoise}%, de-reverb ${s.deReverb}%, EQ [${s.eq.map((v) => `${v >= 0 ? '+' : ''}${v}`).join(', ')}] dB${s.duckingOn ? `, ducking -${s.duckAmount} dB` : ', ducking off'}`;

  const apply = () => {
    const text = summary();
    setApplied(text);
    setAppliedSnapshot(snapshot);
    onAdd?.(text);
  };

  const reset = () => {
    setS(DEFAULTS);
    setCategory('Dialogue');
    setPreset('Balanced Voice');
    setAnalyzed(false);
  };

  const activeColor = CATEGORIES.find((c) => c.id === category)?.color ?? '#FF8A50';

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[#14161A] font-sans text-neutral-200">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#26282E] px-3 py-2.5">
        <div>
          <h2 className="text-[13px] font-semibold text-neutral-100">Essential Sound</h2>
          <p className="text-[11px] text-neutral-500">Tag the clip, then repair and mix</p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="rounded border border-[#26282E] bg-[#181A1F] px-2 py-1 text-[11px] text-neutral-300 hover:border-neutral-600 hover:text-white"
        >
          Reset
        </button>
      </div>

      {/* Category tags */}
      <Section title="Audio Type">
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Audio type">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => pickCategory(c.id)}
                className={`rounded border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-transparent bg-[#1E2128] text-white'
                    : 'border-[#26282E] bg-[#181A1F] text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
                }`}
                style={active ? { boxShadow: `inset 0 0 0 1.5px ${c.color}` } : undefined}
              >
                <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                  {c.id}
                </span>
                <span className="mt-0.5 block text-[10px] leading-tight text-neutral-500">{c.hint}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {PRESETS[category].map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => applyPreset(p.name, p.settings)}
              className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                preset === p.name
                  ? 'bg-[#FF8A50] font-semibold text-black'
                  : 'bg-[#1E2128] text-neutral-300 hover:bg-[#26282E] hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </Section>

      {/* Loudness */}
      <Section
        title="Loudness"
        right={
          <span className="flex items-center gap-2 text-[11px] text-neutral-400">
            Auto-Match
            <Toggle on={s.autoMatch} onClick={() => set('autoMatch', !s.autoMatch)} label="Auto-match loudness" />
          </span>
        }
      >
        <div className="mb-2 flex flex-wrap gap-1.5">
          {LOUDNESS_TARGETS.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => set('loudness', t.value)}
              className={`rounded px-2 py-1 text-[11px] ${
                s.loudness === t.value
                  ? 'bg-[#FF8A50] font-semibold text-black'
                  : 'bg-[#1E2128] text-neutral-300 hover:bg-[#26282E] hover:text-white'
              }`}
            >
              {t.label} {t.value}
            </button>
          ))}
        </div>
        <Slider
          label="Loudness target"
          value={s.loudness}
          min={-36}
          max={-8}
          unit=" LUFS"
          disabled={!s.autoMatch}
          onChange={(v) => set('loudness', v)}
        />

        {/* Meter */}
        <div className="mt-2 rounded border border-[#26282E] bg-[#101114] p-2.5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-neutral-500">Measured</div>
              <div className="font-mono text-[15px] tabular-nums text-neutral-100">
                {analyzed ? `${measured.toFixed(1)} LUFS` : '-- LUFS'}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wide text-neutral-500">Gain</div>
              <div
                className={`font-mono text-[15px] tabular-nums ${gain >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}
              >
                {analyzed && s.autoMatch ? `${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB` : '--'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wide text-neutral-500">Target</div>
              <div className="font-mono text-[15px] tabular-nums" style={{ color: activeColor }}>
                {s.loudness} LUFS
              </div>
            </div>
          </div>
          <div className="mt-2 flex h-2 gap-[2px]" aria-hidden="true">
            {Array.from({ length: 36 }, (_, i) => {
              const level = -40 + i; // dB scale -40..-5
              const lit = analyzed && level <= measured + (s.autoMatch ? gain : 0);
              const isTarget = level === s.loudness;
              return (
                <span
                  key={i}
                  className={`flex-1 rounded-[1px] ${
                    isTarget
                      ? 'bg-white'
                      : lit
                        ? level > -12
                          ? 'bg-red-400'
                          : level > -20
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        : 'bg-neutral-800'
                  }`}
                />
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setAnalyzed(true)}
            className="mt-2.5 w-full rounded border border-[#26282E] bg-[#181A1F] py-1.5 text-[11px] font-medium text-neutral-200 hover:border-neutral-600 hover:text-white"
          >
            {analyzed ? 'Re-analyze clip' : 'Analyze clip loudness'}
          </button>
        </div>
      </Section>

      {/* Repair + clarity */}
      <Section title={category === 'Dialogue' ? 'Repair & Clarity' : 'Clarity'}>
        <div className="space-y-2">
          <Slider label="Clarity" value={s.clarity} min={0} max={100} unit="%" onChange={(v) => set('clarity', v)} />
          <Slider label="De-noise" value={s.deNoise} min={0} max={100} unit="%" onChange={(v) => set('deNoise', v)} />
          <Slider
            label="De-reverb"
            value={s.deReverb}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => set('deReverb', v)}
          />
          <Slider label="De-esser" value={s.deEss} min={0} max={100} unit="%" onChange={(v) => set('deEss', v)} />
          <Slider
            label="Dynamics (compression)"
            value={s.dynamics}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => set('dynamics', v)}
          />
        </div>
        {(s.deNoise > 80 || s.deReverb > 80) && (
          <p className="mt-2 rounded bg-amber-500/10 px-2 py-1.5 text-[11px] leading-snug text-amber-300">
            Very high repair can sound watery. Premiere-style repair works best below 80%.
          </p>
        )}
      </Section>

      {/* EQ */}
      <Section
        title="EQ — 5 Band"
        right={
          <button
            type="button"
            onClick={() => set('eq', [0, 0, 0, 0, 0])}
            className="text-[11px] text-neutral-400 hover:text-white"
          >
            Flatten
          </button>
        }
      >
        <div className="rounded border border-[#26282E] bg-[#101114] px-1 pt-1">
          <svg viewBox="0 0 260 72" className="h-[72px] w-full" role="img" aria-label="EQ curve">
            {[12, 6, 0, -6, -12].map((db) => (
              <line
                key={db}
                x1="0"
                x2="260"
                y1={36 - db * 2.6}
                y2={36 - db * 2.6}
                stroke={db === 0 ? '#3A3D45' : '#22242A'}
                strokeWidth="1"
              />
            ))}
            <polygon points={eqArea} fill={activeColor} opacity="0.16" />
            <polyline points={eqPoints} fill="none" stroke={activeColor} strokeWidth="2" strokeLinejoin="round" />
            {s.eq.map((v, i) => (
              <circle key={i} cx={26 + i * 52} cy={36 - v * 2.6} r="3.5" fill="#14161A" stroke={activeColor} strokeWidth="2" />
            ))}
          </svg>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {EQ_BANDS.map((band, i) => (
            <div key={band} className="text-center">
              <div className="font-mono text-[11px] tabular-nums text-neutral-200">
                {s.eq[i] >= 0 ? '+' : ''}
                {s.eq[i]} dB
              </div>
              <input
                type="range"
                aria-label={`EQ ${band}`}
                min={-12}
                max={12}
                step={1}
                value={s.eq[i]}
                onChange={(e) => {
                  const eq = [...s.eq];
                  eq[i] = Number(e.target.value);
                  set('eq', eq);
                }}
                className="w-full cursor-pointer accent-[#FF8A50]"
              />
              <div className="text-[10px] text-neutral-500">{band}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* Ducking */}
      <Section
        title="Ducking"
        right={<Toggle on={s.duckingOn} onClick={() => set('duckingOn', !s.duckingOn)} label="Enable ducking" />}
      >
        <p className="mb-2.5 text-[11px] leading-snug text-neutral-500">
          {category === 'Dialogue'
            ? 'This clip is the dialogue reference — Music, SFX and Ambience clips duck under it.'
            : `Lower this ${category.toLowerCase()} clip automatically whenever dialogue plays.`}
        </p>
        <div className="space-y-2">
          <Slider
            label="Duck amount"
            value={s.duckAmount}
            min={0}
            max={24}
            unit=" dB"
            disabled={!s.duckingOn}
            onChange={(v) => set('duckAmount', v)}
          />
          <Slider
            label="Sensitivity"
            value={s.duckSensitivity}
            min={0}
            max={100}
            unit="%"
            disabled={!s.duckingOn}
            onChange={(v) => set('duckSensitivity', v)}
          />
          <Slider
            label="Fade duration"
            value={s.duckFade}
            min={50}
            max={1500}
            step={50}
            unit=" ms"
            disabled={!s.duckingOn}
            onChange={(v) => set('duckFade', v)}
          />
        </div>

        {/* Ducking preview */}
        <div
          className={`mt-2.5 rounded border border-[#26282E] bg-[#101114] p-2.5 ${s.duckingOn ? '' : 'opacity-40'}`}
          aria-hidden="true"
        >
          <div className="relative h-10">
            <div className="absolute inset-x-0 top-1 h-px bg-neutral-700" />
            <div
              className="absolute left-[32%] right-[32%] rounded-b bg-[#FF8A50]/25 transition-all"
              style={{ top: 4, height: `${4 + (s.duckAmount / 24) * 30}px` }}
            />
            <div className="absolute left-0 top-0 text-[9px] uppercase tracking-wide text-neutral-500">
              {category}
            </div>
            <div className="absolute left-1/2 top-0 -translate-x-1/2 text-[9px] uppercase tracking-wide text-[#4DA3FF]">
              Dialogue
            </div>
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 font-mono text-[10px] tabular-nums text-[#FF8A50]">
              -{s.duckAmount} dB
            </div>
          </div>
        </div>
      </Section>

      {/* Apply */}
      <div className="mt-auto px-3 py-3">
        {applied && (
          <p
            className={`mb-2 rounded px-2 py-1.5 text-[11px] leading-snug ${
              dirty ? 'bg-amber-500/10 text-amber-300' : 'bg-emerald-500/10 text-emerald-300'
            }`}
            role="status"
          >
            {dirty ? 'Settings changed since last apply — apply again to update the clip.' : `Applied: ${applied}`}
          </p>
        )}
        <button
          type="button"
          onClick={apply}
          className="w-full rounded bg-[#FF8A50] py-2 text-[13px] font-semibold text-black transition-colors hover:bg-[#FF9A66] active:bg-[#F57A3D]"
        >
          {applied && !dirty ? 'Applied to clip' : `Apply to ${category} clip`}
        </button>
        <p className="mt-1.5 text-center text-[10px] text-neutral-600">
          {category} · {s.loudness} LUFS · clarity {s.clarity}% · de-noise {s.deNoise}%
          {s.duckingOn ? ` · duck -${s.duckAmount} dB` : ''}
        </p>
      </div>
    </div>
  );
}
