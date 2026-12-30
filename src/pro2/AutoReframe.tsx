import { useMemo, useState } from 'react';

type AutoReframeProps = {
  onAdd?: (t: string) => void;
};

type Preset = {
  id: string;
  label: string;
  ratio: number; // width / height
  output: string;
  use: string;
  safeBottom: number; // % of crop height kept clear for platform UI
};

const PRESETS: Preset[] = [
  { id: '9-16', label: '9:16', ratio: 9 / 16, output: '1080 x 1920', use: 'Reels / Shorts / TikTok', safeBottom: 20 },
  { id: '1-1', label: '1:1', ratio: 1, output: '1080 x 1080', use: 'Square feed', safeBottom: 10 },
  { id: '4-5', label: '4:5', ratio: 4 / 5, output: '1080 x 1350', use: 'Portrait feed', safeBottom: 12 },
  { id: '16-9', label: '16:9', ratio: 16 / 9, output: '1920 x 1080', use: 'YouTube / landscape', safeBottom: 8 },
];

const SOURCE_RATIO = 16 / 9;
const SAFE_X = 6; // % inset on each side
const SAFE_TOP = 8; // % inset from the top
const DEFAULTS = { presetId: '9-16', subjectX: 0, subjectY: -6, zoom: 100, safeZone: true };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);

function SliderRow({
  id,
  label,
  valueLabel,
  min,
  max,
  value,
  marks,
  onChange,
}: {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  value: number;
  marks: [string, string];
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          {label}
        </label>
        <span className="rounded border border-[#26282E] bg-[#181A1F] px-2 py-0.5 text-xs font-semibold tabular-nums text-zinc-100">
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="w-full accent-[#FF8A50]"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="flex justify-between text-[10px] font-medium text-zinc-500">
        <span>{marks[0]}</span>
        <span>{marks[1]}</span>
      </div>
    </div>
  );
}

export default function AutoReframe({ onAdd }: AutoReframeProps) {
  const [presetId, setPresetId] = useState(DEFAULTS.presetId);
  const [subjectX, setSubjectX] = useState(DEFAULTS.subjectX);
  const [subjectY, setSubjectY] = useState(DEFAULTS.subjectY);
  const [zoom, setZoom] = useState(DEFAULTS.zoom);
  const [safeZone, setSafeZone] = useState(DEFAULTS.safeZone);
  const [applied, setApplied] = useState(false);

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  // Subject point inside the 16:9 source frame, in % (50/50 = dead centre).
  const sx = 50 + subjectX;
  const sy = 50 + subjectY;

  const crop = useMemo(() => {
    // Largest box of the target ratio that fits the source, shrunk by zoom.
    const fitW = preset.ratio < SOURCE_RATIO ? (preset.ratio / SOURCE_RATIO) * 100 : 100;
    const fitH = preset.ratio < SOURCE_RATIO ? 100 : (SOURCE_RATIO / preset.ratio) * 100;
    const w = fitW / (zoom / 100);
    const h = fitH / (zoom / 100);
    // Centre the crop on the subject, clamped so it never leaves the source.
    const left = clamp(sx - w / 2, 0, 100 - w);
    const top = clamp(sy - h / 2, 0, 100 - h);
    return { w, h, left, top, retained: Math.round((w * h) / 100) };
  }, [preset, zoom, sx, sy]);

  // Subject position relative to the crop box, for the safe-zone check.
  const relX = ((sx - crop.left) / crop.w) * 100;
  const relY = ((sy - crop.top) / crop.h) * 100;
  const subjectSafe =
    relX >= SAFE_X && relX <= 100 - SAFE_X && relY >= SAFE_TOP && relY <= 100 - preset.safeBottom;

  const touch = () => setApplied(false);

  const reset = () => {
    setPresetId(DEFAULTS.presetId);
    setSubjectX(DEFAULTS.subjectX);
    setSubjectY(DEFAULTS.subjectY);
    setZoom(DEFAULTS.zoom);
    setSafeZone(DEFAULTS.safeZone);
    setApplied(false);
  };

  const apply = () => {
    onAdd?.(
      `Auto Reframe ${preset.label} (${preset.output}) - subject X ${signed(subjectX)}%, Y ${signed(subjectY)}%, zoom ${zoom}%, safe zone ${safeZone ? 'on' : 'off'}`,
    );
    setApplied(true);
  };

  return (
    <section className="rounded-md border border-[#26282E] bg-[#14161A] p-3 text-zinc-100">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold">Auto Reframe</h3>
        <span className="rounded border border-[#26282E] bg-[#181A1F] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-300">
          {preset.output}
        </span>
      </div>
      <p className="mb-3 text-[11px] leading-snug text-zinc-400">
        Reframe the clip for another platform. The crop window follows the subject point.
      </p>

      {/* Aspect presets */}
      <div className="mb-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Aspect ratio presets">
        {PRESETS.map((p) => {
          const active = p.id === presetId;
          const iconW = p.ratio >= 1 ? 22 : Math.max(9, Math.round(22 * p.ratio));
          const iconH = p.ratio >= 1 ? Math.max(9, Math.round(22 / p.ratio)) : 22;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              title={`${p.label} - ${p.use} (${p.output})`}
              onClick={() => {
                setPresetId(p.id);
                touch();
              }}
              className={`flex flex-col items-center gap-1.5 rounded-md border px-1 py-2 transition-colors ${
                active
                  ? 'border-[#FF8A50] bg-[#FF8A50]/10 text-zinc-50'
                  : 'border-[#26282E] bg-[#181A1F] text-zinc-400 hover:border-[#3A3D45] hover:text-zinc-200'
              }`}
            >
              <span className="flex h-[22px] items-center" aria-hidden="true">
                <span
                  className={`rounded-[2px] border-2 ${active ? 'border-[#FF8A50]' : 'border-zinc-500'}`}
                  style={{ width: iconW, height: iconH }}
                />
              </span>
              <span className="text-xs font-semibold tabular-nums">{p.label}</span>
            </button>
          );
        })}
      </div>
      <p className="mb-3 text-[11px] text-zinc-500">
        {preset.use} - keeps {crop.retained}% of the source frame
      </p>

      {/* Crop preview: 16:9 source with the reframed crop window on top */}
      <div
        className="relative mb-3 aspect-video w-full overflow-hidden rounded-md border border-[#26282E] bg-gradient-to-b from-zinc-600 via-zinc-700 to-zinc-900"
        role="img"
        aria-label={`Crop preview: ${preset.label} window centred on the subject at X ${signed(subjectX)} percent, Y ${signed(subjectY)} percent`}
      >
        {/* Backdrop shapes so the dimmed area reads as discarded footage */}
        <div className="absolute left-[6%] top-[14%] h-[46%] w-[20%] rounded-sm bg-white/10" aria-hidden="true" />
        <div className="absolute right-[8%] top-[10%] h-[30%] w-[14%] rounded-sm bg-white/10" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 h-[18%] bg-black/25" aria-hidden="true" />

        {/* Subject silhouette at the tracked point */}
        <div
          className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
          style={{ left: `${sx}%`, top: `${sy}%`, width: '13%' }}
          aria-hidden="true"
        >
          <div className="aspect-square w-[58%] rounded-full bg-zinc-200 ring-2 ring-white/60" />
          <div className="mt-[4%] aspect-[2/1] w-full rounded-t-full bg-zinc-900/90" />
        </div>
        {/* Subject crosshair */}
        <div
          className="absolute z-20 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FF8A50]"
          style={{ left: `${sx}%`, top: `${sy}%` }}
          aria-hidden="true"
        >
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF8A50]" />
        </div>

        {/* Crop window: everything outside it is dimmed by the oversized shadow */}
        <div
          className="absolute z-10 border-2 border-[#FF8A50] shadow-[0_0_0_999px_rgba(0,0,0,0.62)] transition-all duration-150"
          style={{ left: `${crop.left}%`, top: `${crop.top}%`, width: `${crop.w}%`, height: `${crop.h}%` }}
          aria-hidden="true"
        >
          {/* Rule-of-thirds grid */}
          <span className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
          <span className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
          <span className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
          <span className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
          {/* Corner handles */}
          <span className="absolute -left-0.5 -top-0.5 h-3 w-3 border-l-[3px] border-t-[3px] border-white" />
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 border-r-[3px] border-t-[3px] border-white" />
          <span className="absolute -bottom-0.5 -left-0.5 h-3 w-3 border-b-[3px] border-l-[3px] border-white" />
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 border-b-[3px] border-r-[3px] border-white" />
          {/* Safe zone */}
          {safeZone && (
            <span
              className={`absolute border border-dashed ${subjectSafe ? 'border-emerald-400/80' : 'border-red-400/90'}`}
              style={{
                left: `${SAFE_X}%`,
                right: `${SAFE_X}%`,
                top: `${SAFE_TOP}%`,
                bottom: `${preset.safeBottom}%`,
              }}
            />
          )}
          <span className="absolute left-1 top-1 rounded-sm bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
            {preset.label}
          </span>
        </div>

        <span className="absolute bottom-1 left-1 z-20 rounded-sm bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
          Source 16:9
        </span>
      </div>

      {/* Safe-zone status */}
      {safeZone && (
        <p
          role="status"
          className={`mb-3 rounded-md border px-2.5 py-2 text-[11px] leading-snug ${
            subjectSafe
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-300'
          }`}
        >
          {subjectSafe
            ? `Subject inside the safe zone. Bottom ${preset.safeBottom}% stays clear for platform captions and controls.`
            : 'Subject is outside the safe zone and may sit under platform captions or controls. Move the subject point or lower the zoom.'}
        </p>
      )}

      {/* Subject + zoom controls */}
      <div className="space-y-3">
        <SliderRow
          id="reframe-subject-x"
          label="Subject X"
          valueLabel={`${signed(subjectX)}%`}
          min={-50}
          max={50}
          value={subjectX}
          marks={['Left', 'Right']}
          onChange={(v) => {
            setSubjectX(v);
            touch();
          }}
        />
        <SliderRow
          id="reframe-subject-y"
          label="Subject Y"
          valueLabel={`${signed(subjectY)}%`}
          min={-50}
          max={50}
          value={subjectY}
          marks={['Top', 'Bottom']}
          onChange={(v) => {
            setSubjectY(v);
            touch();
          }}
        />
        <SliderRow
          id="reframe-zoom"
          label="Zoom"
          valueLabel={`${zoom}%`}
          min={100}
          max={200}
          value={zoom}
          marks={['Fit', '200%']}
          onChange={(v) => {
            setZoom(v);
            touch();
          }}
        />
      </div>

      {/* Safe-zone toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={safeZone}
        onClick={() => {
          setSafeZone(!safeZone);
          touch();
        }}
        className="mt-3 flex w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block text-[13px] font-semibold">Safe zone</span>
          <span className="block text-[11px] leading-snug text-zinc-400">
            Show the area clear of platform captions and controls
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
            safeZone ? 'border-[#FF8A50] bg-[#FF8A50]' : 'border-[#26282E] bg-[#181A1F]'
          }`}
        >
          <span
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow transition-all"
            style={{ left: safeZone ? 24 : 3 }}
          />
        </span>
      </button>

      {/* Actions */}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={apply}
          className="h-8 flex-1 rounded-md bg-[#FF8A50] px-3 text-[13px] font-semibold text-[#20140D] transition hover:brightness-105 active:scale-[0.98]"
        >
          {applied ? 'Applied to clip' : 'Apply reframe'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="h-8 rounded-md border border-[#26282E] bg-[#181A1F] px-3 text-[13px] font-semibold text-zinc-100 transition-colors hover:border-[#3A3D45]"
        >
          Reset
        </button>
      </div>
      {applied && (
        <p role="status" className="mt-2 text-[11px] text-zinc-400">
          Clip note added: Auto Reframe {preset.label}, subject X {signed(subjectX)}%, Y {signed(subjectY)}%,
          zoom {zoom}%.
        </p>
      )}
    </section>
  );
}
