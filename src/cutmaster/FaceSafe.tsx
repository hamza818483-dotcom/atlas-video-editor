import { useMemo, useState } from 'react';

type FaceSafeProps = {
  onAdd?: (t: string) => void;
};

const DEFAULTS = { guides: true, bottom: 14, scrim: 42 };
/** Subtitle band height as a share of frame height, used for overlap checks. */
const BAND = 9;
/** Platform caption / progress area occupies roughly the bottom 10% of a reel. */
const PLATFORM_ZONE = 10;
/** Face box bottom edge, as % from the bottom of the frame. */
const FACE_BOTTOM = 58;

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 text-left"
    >
      <span>
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className="muted block text-[11px] leading-snug">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full border transition-colors"
        style={{
          background: checked ? 'var(--accent)' : 'var(--surface2)',
          borderColor: checked ? 'var(--accent)' : 'var(--border)',
        }}
      >
        <span
          className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow transition-all"
          style={{ left: checked ? 24 : 3 }}
        />
      </span>
    </button>
  );
}

function SliderRow({
  label,
  valueLabel,
  min,
  max,
  step = 1,
  value,
  onChange,
  marks,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (v: number) => void;
  marks: [string, string];
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label className="label" htmlFor={`facesafe-${label}`}>
          {label}
        </label>
        <span className="chip tabular-nums">{valueLabel}</span>
      </div>
      <input
        id={`facesafe-${label}`}
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="muted flex justify-between text-[10px] font-medium">
        <span>{marks[0]}</span>
        <span>{marks[1]}</span>
      </div>
    </div>
  );
}

export default function FaceSafe({ onAdd }: FaceSafeProps) {
  const [guides, setGuides] = useState(DEFAULTS.guides);
  const [bottom, setBottom] = useState(DEFAULTS.bottom);
  const [scrim, setScrim] = useState(DEFAULTS.scrim);
  const [sample, setSample] = useState('কেমিস্ট্রিতে দক্ষতা চাই');
  const [applied, setApplied] = useState(false);

  const status = useMemo(() => {
    if (bottom < PLATFORM_ZONE)
      return {
        ok: false,
        title: 'Too low',
        detail: 'Subtitle sits inside the platform caption and progress area. Raise it above 10%.',
      };
    if (bottom + BAND > FACE_BOTTOM)
      return {
        ok: false,
        title: 'Too high',
        detail: 'Subtitle band reaches the face box. Lower it so the speaker stays clear.',
      };
    if (scrim < 20)
      return {
        ok: false,
        title: 'Scrim too light',
        detail: 'Text may wash out over bright stock. A scrim of 30-55% reads safely.',
      };
    return {
      ok: true,
      title: 'Face-safe',
      detail: 'Subtitle clears the face, the right action rail, and the platform caption area.',
    };
  }, [bottom, scrim]);

  const touch = () => setApplied(false);

  const apply = () => {
    onAdd?.(
      `Face-safe subtitle · bottom ${bottom}% · scrim ${scrim}% · guides ${guides ? 'on' : 'off'} · ${status.title}`,
    );
    setApplied(true);
  };

  const reset = () => {
    setGuides(DEFAULTS.guides);
    setBottom(DEFAULTS.bottom);
    setScrim(DEFAULTS.scrim);
    setApplied(false);
  };

  const guideLine = 'pointer-events-none absolute border-dashed';
  const guideLabel =
    'pointer-events-none absolute rounded-sm bg-black/55 px-1 py-px text-[8px] font-semibold uppercase tracking-wide text-white';

  return (
    <section className="card p-3" aria-label="Face-safe subtitle guides">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="section-title">Face-Safe Subtitles</h3>
          <p className="muted text-[11px] leading-snug">
            Keep captions off the speaker and clear of platform UI.
          </p>
        </div>
        <span
          className="chip shrink-0"
          style={
            status.ok
              ? { borderColor: 'rgba(46,160,90,.5)', color: '#2EA05A' }
              : { borderColor: 'rgba(240,86,35,.55)', color: '#F05623' }
          }
        >
          {status.title}
        </span>
      </div>

      {/* 9:16 preview */}
      <div
        className="relative mx-auto w-full max-w-[240px] overflow-hidden rounded-md border"
        style={{
          aspectRatio: '9 / 16',
          borderColor: 'var(--border)',
          background:
            'linear-gradient(180deg,#3E4A5A 0%,#2B3442 45%,#1C222C 100%)',
        }}
        aria-label="Subtitle position preview"
      >
        {/* Speaker silhouette */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            top: '13%',
            width: '34%',
            aspectRatio: '1',
            background: 'radial-gradient(circle at 38% 32%,#E8C39A,#C89B72 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2"
          style={{
            top: '31%',
            width: '72%',
            height: '34%',
            borderRadius: '50% 50% 0 0 / 62% 62% 0 0',
            background: 'linear-gradient(180deg,#4A5568,#333D4D)',
          }}
        />

        {/* Scrim behind subtitle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0"
          style={{
            height: `${Math.min(bottom + BAND + 10, 72)}%`,
            background: `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,${(scrim / 100).toFixed(2)}) 100%)`,
          }}
        />

        {guides && (
          <>
            {/* Face box */}
            <div
              aria-hidden="true"
              className={`${guideLine} border`}
              style={{
                left: '24%',
                right: '24%',
                top: '9%',
                height: `${100 - FACE_BOTTOM - 9}%`,
                borderColor: 'rgba(255,138,80,.9)',
              }}
            />
            <span className={guideLabel} style={{ left: '25%', top: '9.6%' }}>
              Face
            </span>
            {/* Right action rail */}
            <div
              aria-hidden="true"
              className={`${guideLine} border-l`}
              style={{
                right: '13%',
                top: '38%',
                bottom: `${PLATFORM_ZONE}%`,
                borderColor: 'rgba(255,255,255,.55)',
              }}
            />
            <span
              className={guideLabel}
              style={{ right: '1.5%', top: '39%', writingMode: 'vertical-rl' }}
            >
              Rail
            </span>
            {/* Platform caption zone */}
            <div
              aria-hidden="true"
              className={`${guideLine} border-t`}
              style={{
                left: 0,
                right: 0,
                bottom: `${PLATFORM_ZONE}%`,
                borderColor: 'rgba(240,86,35,.9)',
              }}
            />
            <span className={guideLabel} style={{ left: '3%', bottom: '1.5%' }}>
              Platform UI
            </span>
            {/* Subtitle band */}
            <div
              aria-hidden="true"
              className={`${guideLine} border`}
              style={{
                left: '6%',
                right: '16%',
                bottom: `${bottom}%`,
                height: `${BAND}%`,
                borderColor: status.ok ? 'rgba(46,200,120,.95)' : 'rgba(240,86,35,.95)',
              }}
            />
            <span
              className={guideLabel}
              style={{ left: '7%', bottom: `calc(${bottom}% + ${BAND}% + 3px)` }}
            >
              Subtitle {bottom}%
            </span>
          </>
        )}

        {/* Subtitle sample */}
        <div
          className="absolute flex items-center justify-center px-2 text-center"
          style={{ left: '6%', right: '16%', bottom: `${bottom}%`, height: `${BAND}%` }}
        >
          <span
            className="rounded px-2 py-0.5 text-[13px] font-bold leading-tight text-white"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,.85)' }}
          >
            {sample.trim() || 'Subtitle preview'}
          </span>
        </div>
      </div>

      <p className="muted mt-2 text-center text-[11px] leading-snug" role="status">
        {status.detail}
      </p>

      <div className="mt-3 space-y-3">
        <Toggle
          label="Face-safe guides"
          hint="Face box, action rail, platform UI and subtitle band overlays."
          checked={guides}
          onChange={(v) => {
            setGuides(v);
            touch();
          }}
        />

        <SliderRow
          label="Subtitle bottom"
          valueLabel={`${bottom}%`}
          min={4}
          max={52}
          value={bottom}
          onChange={(v) => {
            setBottom(v);
            touch();
          }}
          marks={['4% · low', '52% · face']}
        />

        <SliderRow
          label="Scrim opacity"
          valueLabel={`${scrim}%`}
          min={0}
          max={85}
          value={scrim}
          onChange={(v) => {
            setScrim(v);
            touch();
          }}
          marks={['0% · none', '85% · dark']}
        />

        <div>
          <label className="label mb-1 block" htmlFor="facesafe-sample">
            Preview text
          </label>
          <input
            id="facesafe-sample"
            className="field"
            value={sample}
            maxLength={60}
            onChange={(e) => setSample(e.target.value)}
            placeholder="Subtitle preview"
          />
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button type="button" className="btn flex-1" onClick={apply}>
          {applied ? 'Added to timeline' : 'Add face-safe subtitle'}
        </button>
        <button type="button" className="btn2" onClick={reset}>
          Reset
        </button>
      </div>
    </section>
  );
}
