import { useMemo, useState } from 'react';
import {
  DEFAULT_AUTO_ZOOM,
  FACE_SAFE_NOTE,
  PUNCH_SCALE_MAX,
  PUNCH_SCALE_MIN,
  assessFaceSafety,
  buildZoomCues,
  normalizeAutoZoom,
  zoomAtTime,
  type AutoZoomSettings,
  type ZoomCaptionCue,
  type ZoomCue,
  type ZoomFaceBox,
  type ZoomTrigger,
} from '../lib/autoZoom';

export interface AutoZoomPanelProps {
  /** Controlled settings; omit for internal state seeded from defaults. */
  value?: Partial<AutoZoomSettings>;
  onChange?: (settings: AutoZoomSettings) => void;
  /** Timeline add hook, same shape as EffectsPanel's onAdd. */
  onAdd?: (label: string) => void;
  /** Ready punch cues; takes precedence over captionCues. */
  cues?: ZoomCue[];
  /** Caption cues to derive punches from (keyword words / cue starts). */
  captionCues?: ZoomCaptionCue[];
  /** Playhead seconds; when set, the preview follows it. */
  currentTime?: number;
  /** Clip length for the preview scrubber. Default 10. */
  duration?: number;
  /** Detected face for the face-safe origin + safety readout. */
  face?: ZoomFaceBox;
}

/** Demo punches so the preview moves before captions exist. */
const DEMO_CUES: ZoomCue[] = [
  { start: 1, keyword: 'keyword' },
  { start: 3.6, keyword: 'number' },
  { start: 6.2, keyword: 'keyword' },
  { start: 8.6, keyword: 'cue' },
];

const TRIGGERS: { id: ZoomTrigger; label: string; hint: string }[] = [
  { id: 'keyword', label: 'Keyword', hint: 'Punch on highlighted keyword / number words' },
  { id: 'cue', label: 'Cue', hint: 'Punch at every caption cue start' },
  { id: 'both', label: 'Both', hint: 'Keywords, plus cue starts without one' },
];

const MOVE_LABEL: Record<string, string> = {
  punch: 'Punch zoom',
  'push-in': 'Slow push-in',
  'zoom-out-reveal': 'Zoom-out reveal',
  none: 'Resting',
};

interface SliderDef {
  key: keyof AutoZoomSettings;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const x = (v: number) => `${v.toFixed(2)}x`;
const sec = (v: number) => `${v.toFixed(2)}s`;
const ms = (v: number) => `${Math.round(v * 1000)}ms`;
const pct = (v: number) => `${Math.round(v)}%`;

const PUNCH_SLIDERS: SliderDef[] = [
  { key: 'punchScale', label: 'Punch scale', min: PUNCH_SCALE_MIN, max: PUNCH_SCALE_MAX, step: 0.01, format: x },
  { key: 'punchAttackSec', label: 'Attack', min: 0.02, max: 0.4, step: 0.01, format: ms },
  { key: 'punchHoldSec', label: 'Hold', min: 0, max: 1.5, step: 0.05, format: sec },
  { key: 'punchReleaseSec', label: 'Release', min: 0.05, max: 1, step: 0.05, format: sec },
  { key: 'minGapSec', label: 'Min gap between punches', min: 0.4, max: 4, step: 0.1, format: sec },
];

const PUSH_SLIDERS: SliderDef[] = [
  { key: 'pushInFrom', label: 'Push-in from', min: 1, max: 1.15, step: 0.01, format: x },
  { key: 'pushInTo', label: 'Push-in to', min: 1, max: 1.18, step: 0.01, format: x },
  { key: 'pushInDurationSec', label: 'Push-in duration', min: 2, max: 20, step: 0.5, format: sec },
];

const REVEAL_SLIDERS: SliderDef[] = [
  { key: 'revealFrom', label: 'Reveal from', min: 1.05, max: 1.3, step: 0.01, format: x },
  { key: 'revealAtSec', label: 'Reveal at', min: 0, max: 10, step: 0.1, format: sec },
  { key: 'revealDurationSec', label: 'Reveal duration', min: 0.3, max: 3, step: 0.1, format: sec },
];

const FRAME_SLIDERS: SliderDef[] = [
  { key: 'originX', label: 'Origin X', min: 20, max: 80, step: 1, format: pct },
  { key: 'originY', label: 'Origin Y (eye line)', min: 10, max: 60, step: 1, format: pct },
  { key: 'maxScale', label: 'Max composed scale', min: PUNCH_SCALE_MIN, max: 1.3, step: 0.01, format: x },
];

function Toggle({
  label, on, onChange,
}: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2 text-xs font-semibold text-gray-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:text-gray-200"
    >
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-[#FF8A50]' : 'bg-gray-300 dark:bg-[#333b47]'}`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`}
        />
      </span>
      {label}
    </button>
  );
}

export default function AutoZoomPanel({
  value, onChange, onAdd, cues, captionCues, currentTime, duration = 10, face,
}: AutoZoomPanelProps) {
  const [internal, setInternal] = useState<AutoZoomSettings>(() =>
    normalizeAutoZoom(value ?? {}),
  );
  const [scrub, setScrub] = useState(1.1);
  const [added, setAdded] = useState('');
  const settings = useMemo(
    () => normalizeAutoZoom(value ?? internal),
    [value, internal],
  );

  const update = (patch: Partial<AutoZoomSettings>) => {
    const next = normalizeAutoZoom({ ...settings, ...patch });
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };

  const zoomCues = useMemo(
    () => cues ?? (captionCues?.length ? buildZoomCues(captionCues, settings) : DEMO_CUES),
    [cues, captionCues, settings],
  );
  const usingDemo = !cues && !captionCues?.length;
  const t = currentTime ?? scrub;
  const sample = zoomAtTime(t, zoomCues, settings, { face });
  const safety = assessFaceSafety(
    Math.max(sample.scale, settings.punchEnabled ? settings.punchScale : 1),
    sample,
    face,
  );

  const sliderRow = (def: SliderDef, disabled: boolean) => {
    const v = settings[def.key] as number;
    const id = `autozoom-${def.key}`;
    return (
      <div key={def.key} className={disabled ? 'opacity-40' : undefined}>
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={id} className="text-xs font-medium text-gray-600 dark:text-gray-300">
            {def.label}
          </label>
          <span className="text-[11px] font-semibold tabular-nums text-gray-500 dark:text-gray-400">
            {def.format(v)}
          </span>
        </div>
        <input
          id={id}
          type="range"
          min={def.min}
          max={def.max}
          step={def.step}
          value={v}
          disabled={disabled}
          onChange={(e) => update({ [def.key]: Number(e.target.value) })}
          onDoubleClick={() =>
            update({ [def.key]: DEFAULT_AUTO_ZOOM[def.key] as number })}
          aria-label={def.label}
          className="atlas-range w-full cursor-pointer disabled:cursor-not-allowed"
        />
      </div>
    );
  };

  const section = (
    title: string,
    enabledKey: 'punchEnabled' | 'pushInEnabled' | 'revealEnabled',
    sliders: SliderDef[],
    extra?: React.ReactNode,
  ) => (
    <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-[#26282E] dark:bg-[#181A1F]">
      <Toggle
        label={title}
        on={settings[enabledKey]}
        onChange={(v) => update({ [enabledKey]: v })}
      />
      {extra}
      <div className="mt-2 flex flex-col gap-1.5">
        {sliders.map((d) => sliderRow(d, !settings.enabled || !settings[enabledKey]))}
      </div>
    </div>
  );

  const addLabel =
    `Auto Zoom punch ${settings.punchScale.toFixed(2)}x on ${settings.trigger}` +
    (settings.pushInEnabled ? ` + push-in to ${settings.pushInTo.toFixed(2)}x` : '') +
    (settings.revealEnabled ? ` + reveal from ${settings.revealFrom.toFixed(2)}x` : '');

  return (
    <section className="card flex w-full flex-col gap-3 p-4" aria-label="Auto Zoom">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Auto Zoom
          </h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
            {zoomCues.length} punches{usingDemo ? ' (demo)' : ''}
          </span>
        </div>
        <Toggle
          label="Enabled"
          on={settings.enabled}
          onChange={(v) => update({ enabled: v })}
        />
      </header>

      {/* Live 9:16 preview: face guide + origin crosshair, scale from lib. */}
      <div className="flex gap-3">
        <div className="relative aspect-[9/16] w-24 shrink-0 overflow-hidden rounded-lg bg-gray-900 ring-1 ring-black/5 dark:ring-white/10">
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg,#334155 0%,#0f766e 55%,#14532d 100%)',
              transform: sample.transform,
              transformOrigin: sample.transformOrigin,
            }}
          >
            {/* Speaker: head + shoulders guide inside the zoomed layer. */}
            <div className="absolute left-1/2 top-[9%] h-[33%] w-[52%] -translate-x-1/2 rounded-full bg-[#f2c9a4]" />
            <div className="absolute left-1/2 top-[42%] h-[38%] w-[86%] -translate-x-1/2 rounded-t-full bg-[#1e3a5f]" />
          </div>
          <div
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FF8A50]"
            style={{ left: `${sample.originX}%`, top: `${sample.originY}%` }}
            aria-hidden="true"
          />
          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/50 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
            {sample.scale.toFixed(2)}x
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-xs leading-snug text-gray-500 dark:text-gray-400">
            Punch in on the spoken keyword, drift in slowly, or start tight
            and reveal the full frame. At {t.toFixed(1)}s:{' '}
            <strong className="text-gray-800 dark:text-gray-100">
              {MOVE_LABEL[sample.move]}
            </strong>{' '}
            · {sample.scale.toFixed(2)}x · origin {Math.round(sample.originX)}% /{' '}
            {Math.round(sample.originY)}%
          </p>
          {currentTime === undefined && (
            <div>
              <label htmlFor="autozoom-scrub" className="text-xs font-medium text-gray-600 dark:text-gray-300">
                Preview time
              </label>
              <input
                id="autozoom-scrub"
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.05}
                value={scrub}
                onChange={(e) => setScrub(Number(e.target.value))}
                aria-label="Preview time"
                className="atlas-range w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-medium tabular-nums text-gray-400 dark:text-gray-500">
                <span>0s</span>
                <span>{duration}s</span>
              </div>
            </div>
          )}
          <p
            role="note"
            className={`rounded-lg px-2.5 py-2 text-[11px] leading-snug ${
              safety.level === 'cropped'
                ? 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300'
                : safety.level === 'tight'
                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                  : 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300'
            }`}
          >
            {safety.message} {FACE_SAFE_NOTE}
          </p>
        </div>
      </div>

      {added && (
        <p
          className="rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300"
          role="status"
        >
          Added to timeline: {added}
        </p>
      )}

      <div className="flex max-h-[560px] flex-col gap-2.5 overflow-y-auto pr-1">
        {section('Punch zoom on keyword / cue', 'punchEnabled', PUNCH_SLIDERS, (
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Punch trigger">
            {TRIGGERS.map((tr) => {
              const active = settings.trigger === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  title={tr.hint}
                  aria-pressed={active}
                  disabled={!settings.enabled || !settings.punchEnabled}
                  onClick={() => update({ trigger: tr.id })}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] disabled:opacity-40 ${
                    active
                      ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:bg-[#181A1F] dark:text-gray-400 dark:hover:bg-[#26282E] dark:hover:text-gray-100'
                  }`}
                >
                  {tr.label}
                </button>
              );
            })}
          </div>
        ))}

        {section('Slow push-in', 'pushInEnabled', PUSH_SLIDERS)}
        {section('Zoom-out reveal', 'revealEnabled', REVEAL_SLIDERS)}

        <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-[#26282E] dark:bg-[#181A1F]">
          <Toggle
            label="Face-safe origin"
            on={settings.faceSafe}
            onChange={(v) => update({ faceSafe: v })}
          />
          <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            On: origin follows the detected face eye line, or the sliders
            below clamped to the safe band (default 50% / 32%). Off:
            origin sliders apply exactly.
          </p>
          <div className="mt-2 flex flex-col gap-1.5">
            {FRAME_SLIDERS.map((d) => sliderRow(d, !settings.enabled))}
          </div>
        </div>
      </div>

      <footer className="flex gap-2">
        <button
          type="button"
          onClick={() => update({ ...DEFAULT_AUTO_ZOOM })}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
        >
          Reset
        </button>
        {onAdd && (
          <button
            type="button"
            disabled={!settings.enabled}
            onClick={() => {
              onAdd(addLabel);
              setAdded(addLabel);
            }}
            className="flex-1 rounded-lg bg-[#FF8A50] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:scale-[0.97] disabled:opacity-40 dark:focus-visible:ring-offset-[#181A1F]"
          >
            + Add to timeline
          </button>
        )}
      </footer>
    </section>
  );
}
