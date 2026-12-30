import { useState } from 'react';

interface InspectorCMProps {
  onAdd?: (t: string) => void;
}

interface PropertyDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  decimals: number;
  initial: number;
}

const PROPERTIES: PropertyDef[] = [
  { key: 'position-x', label: 'Position X', min: -540, max: 540, step: 1, unit: 'px', decimals: 0, initial: 0 },
  { key: 'position-y', label: 'Position Y', min: -960, max: 960, step: 1, unit: 'px', decimals: 0, initial: 0 },
  { key: 'scale', label: 'Scale', min: 10, max: 400, step: 1, unit: '%', decimals: 0, initial: 100 },
  { key: 'opacity', label: 'Opacity', min: 0, max: 100, step: 1, unit: '%', decimals: 0, initial: 100 },
  { key: 'rotation', label: 'Rotation', min: -180, max: 180, step: 1, unit: 'deg', decimals: 0, initial: 0 },
  { key: 'duration', label: 'Duration', min: 0.1, max: 60, step: 0.1, unit: 's', decimals: 1, initial: 5 },
];

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

function defaults(): Record<string, number> {
  return Object.fromEntries(PROPERTIES.map((p) => [p.key, p.initial]));
}

function PropertyRow({
  def,
  value,
  onChange,
  onAdd,
}: {
  def: PropertyDef;
  value: number;
  onChange: (value: number) => void;
  onAdd?: (t: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputId = `inspector-cm-${def.key}`;
  const shown = draft ?? value.toFixed(def.decimals);

  const commit = (raw: string) => {
    const next = Number(raw);
    if (Number.isFinite(next)) {
      onChange(roundTo(clamp(next, def.min, def.max), def.decimals));
    }
    setDraft(null);
  };

  return (
    <div className="grid min-h-8 grid-cols-[92px_minmax(0,1fr)] items-center gap-2">
      <label
        htmlFor={inputId}
        className="truncate text-[11px] font-semibold uppercase tracking-[0.04em]"
        style={{ color: 'var(--muted)' }}
      >
        {def.label}
      </label>
      <div className="flex min-w-0 items-center gap-2">
        <input
          type="range"
          aria-label={`${def.label} slider`}
          min={def.min}
          max={def.max}
          step={def.step}
          value={value}
          onChange={(e) => {
            setDraft(null);
            onChange(roundTo(Number(e.target.value), def.decimals));
          }}
          className="min-w-0 flex-1"
        />
        <div
          className="flex h-8 w-[76px] shrink-0 items-center gap-1 rounded-[var(--radius)] border px-2"
          style={{ background: 'var(--surface2)', borderColor: 'var(--border)' }}
        >
          <input
            id={inputId}
            type="number"
            inputMode="decimal"
            min={def.min}
            max={def.max}
            step={def.step}
            value={shown}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
              if (e.key === 'Escape') setDraft(null);
            }}
            className="w-full min-w-0 bg-transparent text-right text-[13px] tabular-nums outline-none"
            style={{ color: 'var(--text)' }}
          />
          <span className="shrink-0 text-[11px]" style={{ color: 'var(--muted)' }}>
            {def.unit}
          </span>
        </div>
        {onAdd ? (
          <button
            type="button"
            title={`Add ${def.label} keyframe`}
            aria-label={`Add ${def.label} keyframe`}
            onClick={() => onAdd(def.key)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius)] border"
            style={{
              background: 'var(--surface2)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <rect
                x="2.4"
                y="2.4"
                width="7.2"
                height="7.2"
                rx="1"
                transform="rotate(45 6 6)"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function InspectorCM({ onAdd }: InspectorCMProps) {
  const [values, setValues] = useState<Record<string, number>>(defaults);
  const isDefault = PROPERTIES.every((p) => values[p.key] === p.initial);

  return (
    <section
      aria-label="Inspector"
      className="w-full"
      style={{ background: 'var(--surface)', color: 'var(--text)' }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-wide">Inspector</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
            Transform
          </p>
        </div>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => setValues(defaults())}
          className="btn2 shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 py-3">
        {PROPERTIES.map((def) => (
          <PropertyRow
            key={def.key}
            def={def}
            value={values[def.key]}
            onChange={(next) => setValues((prev) => ({ ...prev, [def.key]: next }))}
            onAdd={onAdd}
          />
        ))}
      </div>
    </section>
  );
}
