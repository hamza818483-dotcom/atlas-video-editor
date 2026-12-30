import { useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import type { TrackKind } from '../types';

/**
 * ProPanel — CapCut / Premiere / After Effects grade tools.
 * Clip-type tools call onAdd(title, track); effect-type tools call
 * onApply(id) when provided, otherwise onAdd(title, track).
 */
export interface ProPanelProps {
  onAdd?: (title: string, track?: TrackKind) => void;
  onApply?: (id: string) => void;
}

export interface ProFeature {
  id: string;
  label: string;
  group: string;
}

export const PRO_FEATURES: ProFeature[] = [
  { id: 'keyframes', label: 'Keyframes', group: 'Motion' },
  { id: 'masks', label: 'Masks', group: 'Motion' },
  { id: 'motion-tracking', label: 'Motion Tracking', group: 'Motion' },
  { id: 'stabilize', label: 'Stabilize', group: 'Motion' },
  { id: 'chroma-key', label: 'Chroma Key', group: 'Keying' },
  { id: 'background-remove', label: 'BG Remove (Server)', group: 'Keying' },
  { id: 'blend-mode', label: 'Blend Mode', group: 'Keying' },
  { id: 'opacity', label: 'Opacity', group: 'Keying' },
  { id: 'speed-ramp', label: 'Speed Ramp', group: 'Time' },
  { id: 'freeze-frame', label: 'Freeze Frame', group: 'Time' },
  { id: 'reverse', label: 'Reverse', group: 'Time' },
  { id: 'auto-captions', label: 'Auto Captions', group: 'Captions' },
  { id: 'templates', label: 'Templates', group: 'Design' },
  { id: 'stickers', label: 'Stickers', group: 'Design' },
  { id: 'filters-lut', label: 'Filters / LUT', group: 'Color' },
  { id: 'curves-hsl', label: 'Curves / HSL', group: 'Color' },
  { id: 'adjustment-layer', label: 'Adjustment Layer', group: 'Timeline' },
  { id: 'nested-sequence', label: 'Nested / Compound', group: 'Timeline' },
  { id: 'markers', label: 'Markers', group: 'Timeline' },
  { id: 'multicam', label: 'Multicam', group: 'Timeline' },
  { id: 'noise-reduction', label: 'Noise Reduction', group: 'Audio' },
  { id: 'voice-enhance', label: 'Voice Enhance', group: 'Audio' },
  { id: 'beat-sync', label: 'Beat Sync', group: 'Audio' },
];

const BLEND_MODES = ['Normal', 'Multiply', 'Screen', 'Overlay', 'Soft Light', 'Hard Light', 'Difference', 'Exclusion', 'Darken', 'Lighten', 'Color Dodge', 'Color Burn'];
const KF_PROPS = ['Position X', 'Position Y', 'Scale', 'Rotation', 'Opacity'];
const EASINGS = ['Linear', 'Ease In', 'Ease Out', 'Ease In-Out', 'Hold'];
const MASK_SHAPES = ['Rectangle', 'Ellipse', 'Linear'] as const;

const SPEED_PRESETS: { name: string; points: string }[] = [
  { name: 'Montage', points: '0,26 14,26 22,4 34,4 42,26 60,26' },
  { name: 'Hero', points: '0,6 18,6 30,26 44,26 60,6' },
  { name: 'Slow-Mo', points: '0,8 60,24' },
  { name: 'Bullet', points: '0,4 24,4 30,27 36,4 60,4' },
  { name: 'Pulse', points: '0,22 12,6 24,22 36,6 48,22 60,6' },
  { name: 'Ramp Up', points: '0,27 60,3' },
];

const TEMPLATES = ['Hook Title', 'MCQ Card', 'Countdown', 'Lower Third', 'Quote', 'End Card', 'Chapter', 'Result'];
const SHAPE_STICKERS = ['Circle', 'Square', 'Triangle', 'Star', 'Arrow', 'Line', 'Ring', 'Bar'];
const TEXT_STICKERS = ['NEW', 'HOT', '100%', 'FREE', 'LIVE', '!', '?', 'TOP'];

const FILTERS: { name: string; css: string }[] = [
  { name: 'Teal Orange', css: 'linear-gradient(135deg,#0f766e,#f97316)' },
  { name: 'Cinematic', css: 'linear-gradient(135deg,#1e293b,#475569)' },
  { name: 'Warm Film', css: 'linear-gradient(135deg,#b45309,#fde68a)' },
  { name: 'Cool Matte', css: 'linear-gradient(135deg,#334155,#93c5fd)' },
  { name: 'Vivid', css: 'linear-gradient(135deg,#16a34a,#eab308)' },
  { name: 'Mono', css: 'linear-gradient(135deg,#111827,#d1d5db)' },
  { name: 'Vintage', css: 'linear-gradient(135deg,#78350f,#d6d3d1)' },
  { name: 'Neon', css: 'linear-gradient(135deg,#7c3aed,#06b6d4)' },
];

interface Marker {
  id: number;
  time: number;
  label: string;
  color: string;
}

function clamp(v: number, min: number, max: number): number {
  if (Number.isNaN(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/* ---------- small controls ---------- */

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-gray-50"
      >
        <span className="text-[13px] font-bold text-gray-900">{title}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && <div className="space-y-3 border-t border-gray-100 px-3 py-3">{children}</div>}
    </div>
  );
}

function Num({ label, value, set, min, max, step = 1, unit = '' }: {
  label: string; value: number; set: (v: number) => void;
  min: number; max: number; step?: number; unit?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-[12px] font-semibold text-gray-700">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
        className="min-w-0 flex-1 cursor-pointer"
      />
      <span className="flex shrink-0 items-center gap-0.5">
        <input
          type="number" min={min} max={max} step={step} value={value}
          aria-label={`${label} value`}
          onChange={(e) => set(clamp(Number(e.target.value), min, max))}
          className="w-16 rounded-md border border-gray-200 px-1.5 py-1 text-right text-[12px] font-semibold tabular-nums text-gray-900 outline-none focus:border-green-600"
        />
        {unit && <span className="w-4 text-[11px] font-medium text-gray-400">{unit}</span>}
      </span>
    </div>
  );
}

function Toggle({ label, value, set }: { label: string; value: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-semibold text-gray-700">{label}</span>
      <button
        type="button" role="switch" aria-checked={value} aria-label={label}
        onClick={() => set(!value)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${value ? 'bg-green-600' : 'bg-gray-300'}`}
      >
        <span aria-hidden="true" className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

function Chips<T extends string>({ items, value, set }: { items: readonly T[]; value: T; set: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item} type="button" onClick={() => set(item)} aria-pressed={value === item}
          className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold transition ${
            value === item ? 'border-green-600 bg-green-50 text-green-800' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
          }`}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

function AddBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn w-full transition hover:bg-green-700 active:scale-[0.99]">
      {label}
    </button>
  );
}

const selectCls = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[13px] font-semibold text-gray-900 outline-none focus:border-green-600';
const inputCls = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[13px] font-medium text-gray-900 outline-none focus:border-green-600';

/* ---------- panel ---------- */

export default function ProPanel({ onAdd, onApply }: ProPanelProps) {
  const [open, setOpen] = useState<string>('keyframes');
  const [status, setStatus] = useState('');

  const addClip = (title: string, track: TrackKind, id: string) => {
    if (onAdd) onAdd(title, track);
    else onApply?.(id);
    setStatus(title);
  };
  const applyFx = (title: string, track: TrackKind, id: string) => {
    if (onApply) onApply(id);
    else onAdd?.(title, track);
    setStatus(title);
  };

  // Keyframes
  const [kfProp, setKfProp] = useState(KF_PROPS[2]);
  const [kfTime, setKfTime] = useState(1);
  const [kfValue, setKfValue] = useState(120);
  const [kfEase, setKfEase] = useState(EASINGS[3]);

  // Masks
  const [maskShape, setMaskShape] = useState<(typeof MASK_SHAPES)[number]>('Rectangle');
  const [maskFeather, setMaskFeather] = useState(20);
  const [maskSize, setMaskSize] = useState(60);
  const [maskRot, setMaskRot] = useState(0);
  const [maskInvert, setMaskInvert] = useState(false);

  // Chroma key
  const [chromaColor, setChromaColor] = useState('#00b140');
  const [chromaTol, setChromaTol] = useState(40);
  const [chromaSoft, setChromaSoft] = useState(15);
  const [chromaSpill, setChromaSpill] = useState(30);

  // Speed ramp
  const [speedPreset, setSpeedPreset] = useState(SPEED_PRESETS[0].name);
  const [speedDur, setSpeedDur] = useState(3);

  // Captions
  const [transcript, setTranscript] = useState('');
  const [wordsPer, setWordsPer] = useState(4);
  const [capCount, setCapCount] = useState(0);
  const srtRef = useRef<HTMLInputElement>(null);

  const pushCaptions = (lines: string[]) => {
    const capped = lines.slice(0, 200);
    capped.forEach((line) => {
      if (onAdd) onAdd(line, 'text');
      else onApply?.(`caption:${line}`);
    });
    setCapCount(capped.length);
    setStatus(`Captions ×${capped.length}`);
  };

  const onSrt = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    file.text().then((raw) => {
      const cues = raw
        .replace(/\r/g, '')
        .split(/\n{2,}/)
        .map((block) =>
          block
            .split('\n')
            .filter((l) => l.trim() && !/^\d+$/.test(l.trim()) && !l.includes('-->'))
            .join(' ')
            .replace(/<[^>]+>/g, '')
            .trim(),
        )
        .filter(Boolean);
      pushCaptions(cues);
    }).catch(() => setStatus('SRT read failed'));
  };

  const splitTranscript = () => {
    const words = transcript.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    for (let i = 0; i < words.length; i += wordsPer) lines.push(words.slice(i, i + wordsPer).join(' '));
    if (lines.length) pushCaptions(lines);
  };

  // Filters / color
  const [filterName, setFilterName] = useState(FILTERS[0].name);
  const [filterAmt, setFilterAmt] = useState(80);
  const [curveSh, setCurveSh] = useState(0);
  const [curveMid, setCurveMid] = useState(0);
  const [curveHi, setCurveHi] = useState(0);
  const [hslH, setHslH] = useState(0);
  const [hslS, setHslS] = useState(0);
  const [hslL, setHslL] = useState(0);

  // Timeline
  const [adjDur, setAdjDur] = useState(5);
  const [compoundName, setCompoundName] = useState('Compound 1');
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [markerTime, setMarkerTime] = useState(0);
  const [markerLabel, setMarkerLabel] = useState('');
  const [markerColor, setMarkerColor] = useState('#16a34a');
  const [angles, setAngles] = useState(2);

  // Time / motion
  const [freezeDur, setFreezeDur] = useState(1);
  const [reverseOn, setReverseOn] = useState(false);
  const [stabOn, setStabOn] = useState(false);
  const [stabAmt, setStabAmt] = useState(50);
  const [bgRemove, setBgRemove] = useState(false);
  const [trackX, setTrackX] = useState(50);
  const [trackY, setTrackY] = useState(50);

  // Keying / blend
  const [blend, setBlend] = useState(BLEND_MODES[0]);
  const [opacity, setOpacity] = useState(100);

  // Audio
  const [noiseAmt, setNoiseAmt] = useState(50);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceAmt, setVoiceAmt] = useState(60);
  const [bpm, setBpm] = useState(120);
  const [beats, setBeats] = useState(16);

  const addMarker = () => {
    const label = markerLabel.trim() || `Marker ${markers.length + 1}`;
    setMarkers((m) => [...m, { id: Date.now() + m.length, time: markerTime, label, color: markerColor }].sort((a, b) => a.time - b.time));
    addClip(`Marker · ${label} @${markerTime.toFixed(1)}s`, 'graphic', `marker:${label}@${markerTime}`);
    setMarkerLabel('');
  };

  const addBeatMarkers = () => {
    const step = 60 / bpm;
    const fresh: Marker[] = Array.from({ length: beats }, (_, i) => ({
      id: Date.now() + i, time: Number((i * step).toFixed(2)), label: `Beat ${i + 1}`, color: '#7c3aed',
    }));
    setMarkers((m) => [...m, ...fresh].sort((a, b) => a.time - b.time));
    addClip(`Beat Markers · ${bpm} BPM ×${beats}`, 'audio', `beat-sync:${bpm}bpm:${beats}`);
  };

  const sec = (id: string, title: string, body: ReactNode) => (
    <Section key={id} title={title} open={open === id} onToggle={() => setOpen(open === id ? '' : id)}>
      {body}
    </Section>
  );

  return (
    <section className="card flex w-full flex-col gap-2.5 p-4" aria-label="Pro tools">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-tight text-gray-900">Pro</h2>
        <span className="rounded-full bg-gray-900 px-2.5 py-1 text-[11px] font-bold text-white">{PRO_FEATURES.length} tools</span>
      </header>

      {status && (
        <p role="status" className="truncate rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800">
          Added: {status}
        </p>
      )}

      <div className="flex max-h-[640px] flex-col gap-2 overflow-y-auto pr-1">
        {sec('keyframes', 'Keyframes', <>
          <Chips items={KF_PROPS} value={kfProp} set={setKfProp} />
          <Num label="Time" value={kfTime} set={setKfTime} min={0} max={60} step={0.1} unit="s" />
          <Num label="Value" value={kfValue} set={setKfValue} min={-500} max={500} />
          <select aria-label="Easing" value={kfEase} onChange={(e) => setKfEase(e.target.value)} className={selectCls}>
            {EASINGS.map((e) => <option key={e}>{e}</option>)}
          </select>
          <AddBtn label="Add Keyframe" onClick={() => applyFx(
            `Keyframe · ${kfProp} ${kfValue} @${kfTime.toFixed(1)}s`, 'graphic',
            `keyframe:${kfProp}:${kfValue}@${kfTime}:${kfEase}`,
          )} />
        </>)}

        {sec('masks', 'Masks', <>
          <Chips items={MASK_SHAPES} value={maskShape} set={setMaskShape} />
          <Num label="Feather" value={maskFeather} set={setMaskFeather} min={0} max={100} unit="%" />
          <Num label="Size" value={maskSize} set={setMaskSize} min={5} max={100} unit="%" />
          <Num label="Rotation" value={maskRot} set={setMaskRot} min={-180} max={180} unit="°" />
          <Toggle label="Invert" value={maskInvert} set={setMaskInvert} />
          <AddBtn label="Add Mask" onClick={() => applyFx(
            `Mask · ${maskShape} F${maskFeather}%`, 'graphic',
            `mask:${maskShape}:feather${maskFeather}:size${maskSize}:rot${maskRot}${maskInvert ? ':invert' : ''}`,
          )} />
        </>)}

        {sec('chroma-key', 'Chroma Key', <>
          <div className="flex items-center gap-2">
            <span className="w-24 shrink-0 text-[12px] font-semibold text-gray-700">Key Color</span>
            <input type="color" value={chromaColor} aria-label="Key color" onChange={(e) => setChromaColor(e.target.value)} className="h-9 w-14 cursor-pointer rounded-lg border border-gray-200 bg-white p-0.5" />
            <span className="text-[12px] font-semibold uppercase tabular-nums text-gray-500">{chromaColor}</span>
          </div>
          <Num label="Tolerance" value={chromaTol} set={setChromaTol} min={0} max={100} unit="%" />
          <Num label="Softness" value={chromaSoft} set={setChromaSoft} min={0} max={100} unit="%" />
          <Num label="Spill" value={chromaSpill} set={setChromaSpill} min={0} max={100} unit="%" />
          <AddBtn label="Apply Chroma Key" onClick={() => applyFx(
            `Chroma Key · ${chromaColor} T${chromaTol}%`, 'video',
            `chroma:${chromaColor}:tol${chromaTol}:soft${chromaSoft}:spill${chromaSpill}`,
          )} />
        </>)}

        {sec('speed-ramp', 'Speed Ramp', <>
          <div className="grid grid-cols-3 gap-1.5">
            {SPEED_PRESETS.map((p) => (
              <button
                key={p.name} type="button" onClick={() => setSpeedPreset(p.name)} aria-pressed={speedPreset === p.name}
                className={`rounded-xl border px-2 py-2 transition ${speedPreset === p.name ? 'border-green-600 bg-green-50' : 'border-gray-200 bg-white hover:border-gray-300'}`}
              >
                <svg viewBox="0 0 60 30" className="h-7 w-full" aria-hidden="true">
                  <polyline points={p.points} fill="none" stroke={speedPreset === p.name ? '#16a34a' : '#9ca3af'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className={`mt-1 block text-[11px] font-bold ${speedPreset === p.name ? 'text-green-800' : 'text-gray-700'}`}>{p.name}</span>
              </button>
            ))}
          </div>
          <Num label="Duration" value={speedDur} set={setSpeedDur} min={0.5} max={30} step={0.5} unit="s" />
          <AddBtn label="Apply Speed Ramp" onClick={() => applyFx(
            `Speed Ramp · ${speedPreset} ${speedDur}s`, 'video',
            `speed-ramp:${speedPreset}:${speedDur}s`,
          )} />
        </>)}

        {sec('auto-captions', 'Auto Captions', <>
          <input ref={srtRef} type="file" accept=".srt,text/plain" className="hidden" aria-label="SRT file" onChange={onSrt} />
          <button type="button" onClick={() => srtRef.current?.click()} className="btn2 w-full transition hover:border-green-600 hover:text-green-700">
            SRT Import
          </button>
          <textarea
            value={transcript} onChange={(e) => setTranscript(e.target.value)}
            placeholder="Paste transcript…" rows={3} aria-label="Transcript"
            className={`${inputCls} resize-none`}
          />
          <Num label="Words / line" value={wordsPer} set={(v) => setWordsPer(Math.round(v))} min={1} max={12} />
          <AddBtn label="Split & Add Captions" onClick={splitTranscript} />
          {capCount > 0 && <p className="text-[12px] font-semibold text-green-700">{capCount} captions added</p>}
        </>)}

        {sec('templates', 'Templates', <>
          <div className="grid grid-cols-2 gap-1.5">
            {TEMPLATES.map((t) => (
              <button key={t} type="button" onClick={() => addClip(`Template · ${t}`, 'graphic', `template:${t}`)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-left text-[13px] font-semibold text-gray-900 transition hover:border-green-600 hover:bg-green-50">
                {t}<span className="block text-[10px] font-bold text-green-700">+ Add</span>
              </button>
            ))}
          </div>
        </>)}

        {sec('stickers', 'Stickers', <>
          <div className="grid grid-cols-4 gap-1.5">
            {SHAPE_STICKERS.map((s) => (
              <button key={s} type="button" onClick={() => addClip(`Sticker · ${s}`, 'graphic', `sticker:shape:${s}`)}
                className="rounded-xl border border-gray-200 bg-white px-1 py-2 text-[11px] font-bold text-gray-800 transition hover:border-green-600 hover:bg-green-50">
                {s}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TEXT_STICKERS.map((s) => (
              <button key={s} type="button" onClick={() => addClip(`Sticker · ${s}`, 'graphic', `sticker:text:${s}`)}
                className="rounded-full bg-gray-900 px-3 py-1.5 text-[12px] font-bold text-white transition hover:bg-green-700">
                {s}
              </button>
            ))}
          </div>
        </>)}

        {sec('filters-lut', 'Filters / LUT', <>
          <div className="grid grid-cols-4 gap-1.5">
            {FILTERS.map((f) => (
              <button key={f.name} type="button" onClick={() => setFilterName(f.name)} aria-pressed={filterName === f.name}
                className={`overflow-hidden rounded-xl border text-left transition ${filterName === f.name ? 'border-green-600 ring-1 ring-green-600' : 'border-gray-200 hover:border-gray-300'}`}>
                <span className="block h-9" style={{ background: f.css }} />
                <span className="block truncate px-1.5 py-1 text-[10px] font-bold text-gray-800">{f.name}</span>
              </button>
            ))}
          </div>
          <Num label="Intensity" value={filterAmt} set={setFilterAmt} min={0} max={100} unit="%" />
          <AddBtn label="Apply Filter" onClick={() => applyFx(
            `Filter · ${filterName} ${filterAmt}%`, 'graphic',
            `lut:${filterName}:${filterAmt}`,
          )} />
        </>)}

        {sec('curves-hsl', 'Curves / HSL', <>
          <Num label="Shadows" value={curveSh} set={setCurveSh} min={-100} max={100} />
          <Num label="Midtones" value={curveMid} set={setCurveMid} min={-100} max={100} />
          <Num label="Highlights" value={curveHi} set={setCurveHi} min={-100} max={100} />
          <Num label="Hue" value={hslH} set={setHslH} min={-180} max={180} unit="°" />
          <Num label="Saturation" value={hslS} set={setHslS} min={-100} max={100} />
          <Num label="Luminance" value={hslL} set={setHslL} min={-100} max={100} />
          <AddBtn label="Apply Color" onClick={() => applyFx(
            `Curves/HSL · S${curveSh} M${curveMid} H${curveHi}`, 'graphic',
            `curves-hsl:sh${curveSh}:mid${curveMid}:hi${curveHi}:h${hslH}:s${hslS}:l${hslL}`,
          )} />
        </>)}

        {sec('adjustment-layer', 'Adjustment Layer', <>
          <Num label="Duration" value={adjDur} set={setAdjDur} min={0.5} max={120} step={0.5} unit="s" />
          <AddBtn label="Add Adjustment Layer" onClick={() => addClip(
            `Adjustment Layer · ${adjDur}s`, 'graphic', `adjustment-layer:${adjDur}s`,
          )} />
        </>)}

        {sec('nested-sequence', 'Nested / Compound', <>
          <input value={compoundName} onChange={(e) => setCompoundName(e.target.value)} aria-label="Compound name" className={inputCls} />
          <AddBtn label="Add Compound Clip" onClick={() => addClip(
            `Compound · ${compoundName.trim() || 'Compound'}`, 'video',
            `compound:${compoundName.trim() || 'Compound'}`,
          )} />
        </>)}

        {sec('markers', 'Markers', <>
          <div className="flex gap-1.5">
            <input value={markerLabel} onChange={(e) => setMarkerLabel(e.target.value)} placeholder="Label" aria-label="Marker label" className={inputCls} />
            <input type="color" value={markerColor} aria-label="Marker color" onChange={(e) => setMarkerColor(e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white p-0.5" />
          </div>
          <Num label="Time" value={markerTime} set={setMarkerTime} min={0} max={600} step={0.1} unit="s" />
          <AddBtn label="Add Marker" onClick={addMarker} />
          {markers.length > 0 && (
            <ul className="max-h-36 space-y-1 overflow-y-auto pr-1">
              {markers.map((m) => (
                <li key={m.id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.color }} />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-gray-800">{m.label}</span>
                  <span className="text-[11px] font-medium tabular-nums text-gray-400">{m.time.toFixed(1)}s</span>
                  <button type="button" aria-label={`Delete ${m.label}`} onClick={() => setMarkers((all) => all.filter((x) => x.id !== m.id))}
                    className="shrink-0 px-1 text-[13px] font-bold text-gray-400 transition hover:text-red-600">×</button>
                </li>
              ))}
            </ul>
          )}
        </>)}

        {sec('time-tools', 'Freeze / Reverse', <>
          <Num label="Freeze" value={freezeDur} set={setFreezeDur} min={0.1} max={10} step={0.1} unit="s" />
          <AddBtn label="Add Freeze Frame" onClick={() => addClip(
            `Freeze Frame · ${freezeDur.toFixed(1)}s`, 'video', `freeze-frame:${freezeDur}s`,
          )} />
          <Toggle label="Reverse" value={reverseOn} set={(v) => {
            setReverseOn(v);
            applyFx(`Reverse · ${v ? 'On' : 'Off'}`, 'video', `reverse:${v ? 'on' : 'off'}`);
          }} />
        </>)}

        {sec('stabilize', 'Stabilize / BG Remove', <>
          <Toggle label="Stabilize" value={stabOn} set={(v) => {
            setStabOn(v);
            applyFx(`Stabilize · ${v ? `${stabAmt}%` : 'Off'}`, 'video', `stabilize:${v ? stabAmt : 'off'}`);
          }} />
          <Num label="Strength" value={stabAmt} set={setStabAmt} min={0} max={100} unit="%" />
          <Toggle label="BG Remove (Server)" value={bgRemove} set={(v) => {
            setBgRemove(v);
            applyFx(`BG Remove (Server) · ${v ? 'On' : 'Off'}`, 'video', `bg-remove-server:${v ? 'on' : 'off'}`);
          }} />
        </>)}

        {sec('motion-tracking', 'Motion Tracking', <>
          <p className="text-[11px] font-semibold text-gray-400">Manual keyframes</p>
          <Num label="Point X" value={trackX} set={setTrackX} min={0} max={100} unit="%" />
          <Num label="Point Y" value={trackY} set={setTrackY} min={0} max={100} unit="%" />
          <AddBtn label="Add Track Point" onClick={() => applyFx(
            `Track Point · ${trackX}%, ${trackY}%`, 'graphic',
            `motion-track:manual:${trackX},${trackY}`,
          )} />
        </>)}

        {sec('multicam', 'Multicam', <>
          <p className="text-[11px] font-semibold text-gray-400">Angle clips</p>
          <Num label="Angles" value={angles} set={(v) => setAngles(Math.round(v))} min={2} max={4} />
          <AddBtn label="Add Multicam" onClick={() => addClip(
            `Multicam · ${angles} angles`, 'video', `multicam:${angles}`,
          )} />
        </>)}

        {sec('blend-opacity', 'Blend / Opacity', <>
          <select aria-label="Blend mode" value={blend} onChange={(e) => setBlend(e.target.value)} className={selectCls}>
            {BLEND_MODES.map((b) => <option key={b}>{b}</option>)}
          </select>
          <Num label="Opacity" value={opacity} set={setOpacity} min={0} max={100} unit="%" />
          <AddBtn label="Apply Blend" onClick={() => applyFx(
            `Blend · ${blend} ${opacity}%`, 'graphic',
            `blend:${blend}:opacity${opacity}`,
          )} />
        </>)}

        {sec('audio-tools', 'Noise / Voice', <>
          <Num label="Noise Reduction" value={noiseAmt} set={setNoiseAmt} min={0} max={100} unit="%" />
          <AddBtn label="Apply Noise Reduction" onClick={() => applyFx(
            `Noise Reduction · ${noiseAmt}%`, 'audio', `noise-reduction:${noiseAmt}`,
          )} />
          <Toggle label="Voice Enhance" value={voiceOn} set={(v) => {
            setVoiceOn(v);
            applyFx(`Voice Enhance · ${v ? `${voiceAmt}%` : 'Off'}`, 'audio', `voice-enhance:${v ? voiceAmt : 'off'}`);
          }} />
          <Num label="Enhance" value={voiceAmt} set={setVoiceAmt} min={0} max={100} unit="%" />
        </>)}

        {sec('beat-sync', 'Beat Sync', <>
          <Num label="BPM" value={bpm} set={(v) => setBpm(Math.round(v))} min={40} max={240} />
          <Num label="Beats" value={beats} set={(v) => setBeats(Math.round(v))} min={1} max={128} />
          <AddBtn label="Add Beat Markers" onClick={addBeatMarkers} />
        </>)}
      </div>
    </section>
  );
}
