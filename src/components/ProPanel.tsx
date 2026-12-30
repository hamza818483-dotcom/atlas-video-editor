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

const GROUPS = ['Motion', 'Keying', 'Time', 'Captions', 'Design', 'Color', 'Timeline', 'Audio'] as const;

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

/* ---------- icons (stroke, currentColor) ---------- */

const ICON_PATHS: Record<string, ReactNode> = {
  keyframes: <path d="M12 3l7 9-7 9-7-9z" />,
  masks: <><rect x="4" y="6" width="16" height="12" rx="2" /><circle cx="12" cy="12" r="3" /></>,
  'motion-tracking': <><circle cx="12" cy="12" r="6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>,
  stabilize: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  'chroma-key': <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18" /></>,
  'blend-opacity': <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></>,
  'speed-ramp': <><path d="M4 17a8 8 0 1 1 16 0" /><path d="M12 17l4-5" /></>,
  'time-tools': <><path d="M11 6 5 12l6 6z" /><path d="M20 6l-6 6 6 6z" /></>,
  'auto-captions': <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 12h4M14 12h3M7 15.5h7" /></>,
  templates: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M10 10v10" /></>,
  stickers: <path d="m12 3 2.7 5.6 6.1.8-4.4 4.2 1.1 6L12 16.8 6.5 19.6l1.1-6L3.2 9.4l6.1-.8z" />,
  'filters-lut': <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m5 19 5-5 3 3 3-3 3 3" /></>,
  'curves-hsl': <><path d="M4 4v16h16" /><path d="M5 19C11 19 13 5 20 5" /></>,
  'adjustment-layer': <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  'nested-sequence': <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  markers: <><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" /><circle cx="12" cy="11" r="2.2" /></>,
  multicam: <><rect x="3" y="7" width="12" height="10" rx="2" /><path d="m15 11 6-3.5v9L15 13" /></>,
  'audio-tools': <path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 10v4" />,
  'beat-sync': <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
};

function ToolIcon({ id }: { id: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[id]}
    </svg>
  );
}

/* ---------- small controls ---------- */

function Section({ id, title, tag, open, onToggle, children }: {
  id: string; title: string; tag?: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className={`overflow-hidden rounded-xl border bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)] transition-colors dark:bg-gray-900 dark:shadow-none ${
      open ? 'border-green-600/50 dark:border-green-500/40' : 'border-gray-200 dark:border-gray-800'
    }`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
      >
        <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
          open ? 'bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-[#181A1F] dark:text-gray-400'
        }`}>
          <ToolIcon id={id} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-gray-900 dark:text-gray-100">{title}</span>
        {tag && (
          <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-500 dark:bg-[#181A1F] dark:text-gray-400">
            {tag}
          </span>
        )}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className={`shrink-0 text-gray-400 transition-transform dark:text-gray-500 ${open ? 'rotate-180' : ''}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && <div className="space-y-3 border-t border-gray-100 px-3 py-3 dark:border-gray-800">{children}</div>}
    </div>
  );
}

function Num({ label, value, set, min, max, step = 1, unit = '' }: {
  label: string; value: number; set: (v: number) => void;
  min: number; max: number; step?: number; unit?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-[12px] font-semibold text-gray-700 dark:text-gray-300">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
        className="min-w-0 flex-1 cursor-pointer accent-green-600"
      />
      <span className="flex shrink-0 items-center gap-0.5">
        <input
          type="number" min={min} max={max} step={step} value={value}
          aria-label={`${label} value`}
          onChange={(e) => set(clamp(Number(e.target.value), min, max))}
          className="w-16 rounded-md border border-gray-200 bg-white px-1.5 py-1 text-right text-[12px] font-semibold tabular-nums text-gray-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100 dark:focus:border-green-500"
        />
        {unit && <span className="w-4 text-[11px] font-medium text-gray-400 dark:text-gray-500">{unit}</span>}
      </span>
    </div>
  );
}

function Toggle({ label, value, set }: { label: string; value: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-300">{label}</span>
      <button
        type="button" role="switch" aria-checked={value} aria-label={label}
        onClick={() => set(!value)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${value ? 'bg-green-600' : 'bg-gray-300 dark:bg-gray-700'}`}
      >
        <span aria-hidden="true" className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all dark:bg-gray-100 ${value ? 'left-[22px]' : 'left-0.5'}`} />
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
            value === item
              ? 'border-green-600 bg-green-50 text-green-800 dark:border-green-500 dark:bg-green-500/10 dark:text-green-300'
              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-gray-600'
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

const selectCls = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[13px] font-semibold text-gray-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100 dark:focus:border-green-500';
const inputCls = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[13px] font-medium text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100 dark:placeholder:text-gray-500 dark:focus:border-green-500';
const colorCls = 'cursor-pointer rounded-lg border border-gray-200 bg-white p-0.5 dark:border-[#26282E] dark:bg-[#181A1F]';
const tileCls = 'rounded-xl border border-gray-200 bg-white transition hover:border-green-600 hover:bg-green-50 dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-green-500 dark:hover:bg-green-500/10';

interface ToolSection {
  id: string;
  title: string;
  group: (typeof GROUPS)[number];
  tag?: string;
  keywords: string;
  body: ReactNode;
}

/* ---------- panel ---------- */

export default function ProPanel({ onAdd, onApply }: ProPanelProps) {
  const [open, setOpen] = useState<string>('keyframes');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('All');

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

  const sections: ToolSection[] = [
    {
      id: 'keyframes', title: 'Keyframes', group: 'Motion',
      keywords: 'keyframe position scale rotation opacity easing animation',
      body: <>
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
      </>,
    },
    {
      id: 'masks', title: 'Masks', group: 'Motion',
      keywords: 'mask rectangle ellipse linear feather invert crop',
      body: <>
        <Chips<(typeof MASK_SHAPES)[number]> items={MASK_SHAPES} value={maskShape} set={setMaskShape} />
        <Num label="Feather" value={maskFeather} set={setMaskFeather} min={0} max={100} unit="%" />
        <Num label="Size" value={maskSize} set={setMaskSize} min={5} max={100} unit="%" />
        <Num label="Rotation" value={maskRot} set={setMaskRot} min={-180} max={180} unit="°" />
        <Toggle label="Invert" value={maskInvert} set={setMaskInvert} />
        <AddBtn label="Add Mask" onClick={() => applyFx(
          `Mask · ${maskShape} F${maskFeather}%`, 'graphic',
          `mask:${maskShape}:feather${maskFeather}:size${maskSize}:rot${maskRot}${maskInvert ? ':invert' : ''}`,
        )} />
      </>,
    },
    {
      id: 'motion-tracking', title: 'Motion Tracking', group: 'Motion', tag: 'Manual',
      keywords: 'track point follow manual keyframe',
      body: <>
        <Num label="Point X" value={trackX} set={setTrackX} min={0} max={100} unit="%" />
        <Num label="Point Y" value={trackY} set={setTrackY} min={0} max={100} unit="%" />
        <AddBtn label="Add Track Point" onClick={() => applyFx(
          `Track Point · ${trackX}%, ${trackY}%`, 'graphic',
          `motion-track:manual:${trackX},${trackY}`,
        )} />
      </>,
    },
    {
      id: 'stabilize', title: 'Stabilize / BG Remove', group: 'Motion', tag: 'Server BG',
      keywords: 'stabilize shake background remove server cutout',
      body: <>
        <Toggle label="Stabilize" value={stabOn} set={(v) => {
          setStabOn(v);
          applyFx(`Stabilize · ${v ? `${stabAmt}%` : 'Off'}`, 'video', `stabilize:${v ? stabAmt : 'off'}`);
        }} />
        <Num label="Strength" value={stabAmt} set={setStabAmt} min={0} max={100} unit="%" />
        <Toggle label="BG Remove (Server)" value={bgRemove} set={(v) => {
          setBgRemove(v);
          applyFx(`BG Remove (Server) · ${v ? 'On' : 'Off'}`, 'video', `bg-remove-server:${v ? 'on' : 'off'}`);
        }} />
      </>,
    },
    {
      id: 'chroma-key', title: 'Chroma Key', group: 'Keying',
      keywords: 'chroma green screen key tolerance spill',
      body: <>
        <div className="flex items-center gap-2">
          <span className="w-24 shrink-0 text-[12px] font-semibold text-gray-700 dark:text-gray-300">Key Color</span>
          <input type="color" value={chromaColor} aria-label="Key color" onChange={(e) => setChromaColor(e.target.value)} className={`h-9 w-14 ${colorCls}`} />
          <span className="text-[12px] font-semibold uppercase tabular-nums text-gray-500 dark:text-gray-400">{chromaColor}</span>
        </div>
        <Num label="Tolerance" value={chromaTol} set={setChromaTol} min={0} max={100} unit="%" />
        <Num label="Softness" value={chromaSoft} set={setChromaSoft} min={0} max={100} unit="%" />
        <Num label="Spill" value={chromaSpill} set={setChromaSpill} min={0} max={100} unit="%" />
        <AddBtn label="Apply Chroma Key" onClick={() => applyFx(
          `Chroma Key · ${chromaColor} T${chromaTol}%`, 'video',
          `chroma:${chromaColor}:tol${chromaTol}:soft${chromaSoft}:spill${chromaSpill}`,
        )} />
      </>,
    },
    {
      id: 'blend-opacity', title: 'Blend / Opacity', group: 'Keying',
      keywords: 'blend mode multiply screen overlay opacity alpha',
      body: <>
        <select aria-label="Blend mode" value={blend} onChange={(e) => setBlend(e.target.value)} className={selectCls}>
          {BLEND_MODES.map((b) => <option key={b}>{b}</option>)}
        </select>
        <Num label="Opacity" value={opacity} set={setOpacity} min={0} max={100} unit="%" />
        <AddBtn label="Apply Blend" onClick={() => applyFx(
          `Blend · ${blend} ${opacity}%`, 'graphic',
          `blend:${blend}:opacity${opacity}`,
        )} />
      </>,
    },
    {
      id: 'speed-ramp', title: 'Speed Ramp', group: 'Time',
      keywords: 'speed ramp slow motion montage hero bullet curve velocity',
      body: <>
        <div className="grid grid-cols-3 gap-1.5">
          {SPEED_PRESETS.map((p) => (
            <button
              key={p.name} type="button" onClick={() => setSpeedPreset(p.name)} aria-pressed={speedPreset === p.name}
              className={`rounded-xl border px-2 py-2 transition ${speedPreset === p.name
                ? 'border-green-600 bg-green-50 dark:border-green-500 dark:bg-green-500/10'
                : 'border-gray-200 bg-white hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-gray-600'}`}
            >
              <svg viewBox="0 0 60 30" aria-hidden="true" className={`h-7 w-full ${speedPreset === p.name ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}`}>
                <polyline points={p.points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className={`mt-1 block text-[11px] font-bold ${speedPreset === p.name ? 'text-green-800 dark:text-green-300' : 'text-gray-700 dark:text-gray-300'}`}>{p.name}</span>
            </button>
          ))}
        </div>
        <Num label="Duration" value={speedDur} set={setSpeedDur} min={0.5} max={30} step={0.5} unit="s" />
        <AddBtn label="Apply Speed Ramp" onClick={() => applyFx(
          `Speed Ramp · ${speedPreset} ${speedDur}s`, 'video',
          `speed-ramp:${speedPreset}:${speedDur}s`,
        )} />
      </>,
    },
    {
      id: 'time-tools', title: 'Freeze / Reverse', group: 'Time',
      keywords: 'freeze frame reverse rewind backwards',
      body: <>
        <Num label="Freeze" value={freezeDur} set={setFreezeDur} min={0.1} max={10} step={0.1} unit="s" />
        <AddBtn label="Add Freeze Frame" onClick={() => addClip(
          `Freeze Frame · ${freezeDur.toFixed(1)}s`, 'video', `freeze-frame:${freezeDur}s`,
        )} />
        <Toggle label="Reverse" value={reverseOn} set={(v) => {
          setReverseOn(v);
          applyFx(`Reverse · ${v ? 'On' : 'Off'}`, 'video', `reverse:${v ? 'on' : 'off'}`);
        }} />
      </>,
    },
    {
      id: 'auto-captions', title: 'Auto Captions', group: 'Captions', tag: 'SRT / Text',
      keywords: 'caption subtitle srt transcript words',
      body: <>
        <input ref={srtRef} type="file" accept=".srt,text/plain" className="hidden" aria-label="SRT file" onChange={onSrt} />
        <button type="button" onClick={() => srtRef.current?.click()} className="btn2 w-full transition hover:border-green-600 hover:text-green-700 dark:hover:border-green-500 dark:hover:text-green-400">
          SRT Import
        </button>
        <textarea
          value={transcript} onChange={(e) => setTranscript(e.target.value)}
          placeholder="Paste transcript…" rows={3} aria-label="Transcript"
          className={`${inputCls} resize-none`}
        />
        <Num label="Words / line" value={wordsPer} set={(v) => setWordsPer(Math.round(v))} min={1} max={12} />
        <AddBtn label="Split & Add Captions" onClick={splitTranscript} />
        {capCount > 0 && <p className="text-[12px] font-semibold text-green-700 dark:text-green-400">{capCount} captions added</p>}
      </>,
    },
    {
      id: 'templates', title: 'Templates', group: 'Design',
      keywords: 'template title lower third countdown quote end card chapter result mcq',
      body: (
        <div className="grid grid-cols-2 gap-1.5">
          {TEMPLATES.map((t) => (
            <button key={t} type="button" onClick={() => addClip(`Template · ${t}`, 'graphic', `template:${t}`)}
              className={`${tileCls} px-3 py-2.5 text-left text-[13px] font-semibold text-gray-900 dark:text-gray-100`}>
              {t}<span className="block text-[10px] font-bold text-green-700 dark:text-green-400">+ Add</span>
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'stickers', title: 'Stickers', group: 'Design',
      keywords: 'sticker shape circle square star arrow badge text',
      body: <>
        <div className="grid grid-cols-4 gap-1.5">
          {SHAPE_STICKERS.map((s) => (
            <button key={s} type="button" onClick={() => addClip(`Sticker · ${s}`, 'graphic', `sticker:shape:${s}`)}
              className={`${tileCls} px-1 py-2 text-[11px] font-bold text-gray-800 dark:text-gray-200`}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TEXT_STICKERS.map((s) => (
            <button key={s} type="button" onClick={() => addClip(`Sticker · ${s}`, 'graphic', `sticker:text:${s}`)}
              className="rounded-full bg-gray-900 px-3 py-1.5 text-[12px] font-bold text-white transition hover:bg-green-700 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-green-600 dark:hover:text-white">
              {s}
            </button>
          ))}
        </div>
      </>,
    },
    {
      id: 'filters-lut', title: 'Filters / LUT', group: 'Color',
      keywords: 'filter lut cinematic vintage mono neon grade look',
      body: <>
        <div className="grid grid-cols-4 gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.name} type="button" onClick={() => setFilterName(f.name)} aria-pressed={filterName === f.name}
              className={`overflow-hidden rounded-xl border bg-white text-left transition dark:bg-[#181A1F] ${filterName === f.name
                ? 'border-green-600 ring-1 ring-green-600 dark:border-green-500 dark:ring-green-500'
                : 'border-gray-200 hover:border-gray-300 dark:border-[#26282E] dark:hover:border-gray-600'}`}>
              <span className="block h-9" style={{ background: f.css }} />
              <span className="block truncate px-1.5 py-1 text-[10px] font-bold text-gray-800 dark:text-gray-200">{f.name}</span>
            </button>
          ))}
        </div>
        <Num label="Intensity" value={filterAmt} set={setFilterAmt} min={0} max={100} unit="%" />
        <AddBtn label="Apply Filter" onClick={() => applyFx(
          `Filter · ${filterName} ${filterAmt}%`, 'graphic',
          `lut:${filterName}:${filterAmt}`,
        )} />
      </>,
    },
    {
      id: 'curves-hsl', title: 'Curves / HSL', group: 'Color',
      keywords: 'curves hsl hue saturation luminance shadows midtones highlights grade',
      body: <>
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
      </>,
    },
    {
      id: 'adjustment-layer', title: 'Adjustment Layer', group: 'Timeline',
      keywords: 'adjustment layer effect duration',
      body: <>
        <Num label="Duration" value={adjDur} set={setAdjDur} min={0.5} max={120} step={0.5} unit="s" />
        <AddBtn label="Add Adjustment Layer" onClick={() => addClip(
          `Adjustment Layer · ${adjDur}s`, 'graphic', `adjustment-layer:${adjDur}s`,
        )} />
      </>,
    },
    {
      id: 'nested-sequence', title: 'Nested / Compound', group: 'Timeline',
      keywords: 'nested compound sequence precompose group clip',
      body: <>
        <input value={compoundName} onChange={(e) => setCompoundName(e.target.value)} aria-label="Compound name" className={inputCls} />
        <AddBtn label="Add Compound Clip" onClick={() => addClip(
          `Compound · ${compoundName.trim() || 'Compound'}`, 'video',
          `compound:${compoundName.trim() || 'Compound'}`,
        )} />
      </>,
    },
    {
      id: 'markers', title: 'Markers', group: 'Timeline',
      keywords: 'marker label color time chapter point',
      body: <>
        <div className="flex gap-1.5">
          <input value={markerLabel} onChange={(e) => setMarkerLabel(e.target.value)} placeholder="Label" aria-label="Marker label" className={inputCls} />
          <input type="color" value={markerColor} aria-label="Marker color" onChange={(e) => setMarkerColor(e.target.value)} className={`h-10 w-12 shrink-0 ${colorCls}`} />
        </div>
        <Num label="Time" value={markerTime} set={setMarkerTime} min={0} max={600} step={0.1} unit="s" />
        <AddBtn label="Add Marker" onClick={addMarker} />
        {markers.length > 0 && (
          <ul className="max-h-36 space-y-1 overflow-y-auto pr-1">
            {markers.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-1.5 dark:bg-[#181A1F]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.color }} />
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-gray-800 dark:text-gray-200">{m.label}</span>
                <span className="text-[11px] font-medium tabular-nums text-gray-400 dark:text-gray-500">{m.time.toFixed(1)}s</span>
                <button type="button" aria-label={`Delete ${m.label}`} onClick={() => setMarkers((all) => all.filter((x) => x.id !== m.id))}
                  className="shrink-0 px-1 text-[13px] font-bold text-gray-400 transition hover:text-red-600 dark:text-gray-500 dark:hover:text-red-400">×</button>
              </li>
            ))}
          </ul>
        )}
      </>,
    },
    {
      id: 'multicam', title: 'Multicam', group: 'Timeline', tag: 'Angle clips',
      keywords: 'multicam angle camera switch',
      body: <>
        <Num label="Angles" value={angles} set={(v) => setAngles(Math.round(v))} min={2} max={4} />
        <AddBtn label="Add Multicam" onClick={() => addClip(
          `Multicam · ${angles} angles`, 'video', `multicam:${angles}`,
        )} />
      </>,
    },
    {
      id: 'audio-tools', title: 'Noise / Voice', group: 'Audio',
      keywords: 'noise reduction voice enhance denoise clean audio',
      body: <>
        <Num label="Noise Reduction" value={noiseAmt} set={setNoiseAmt} min={0} max={100} unit="%" />
        <AddBtn label="Apply Noise Reduction" onClick={() => applyFx(
          `Noise Reduction · ${noiseAmt}%`, 'audio', `noise-reduction:${noiseAmt}`,
        )} />
        <Toggle label="Voice Enhance" value={voiceOn} set={(v) => {
          setVoiceOn(v);
          applyFx(`Voice Enhance · ${v ? `${voiceAmt}%` : 'Off'}`, 'audio', `voice-enhance:${v ? voiceAmt : 'off'}`);
        }} />
        <Num label="Enhance" value={voiceAmt} set={setVoiceAmt} min={0} max={100} unit="%" />
      </>,
    },
    {
      id: 'beat-sync', title: 'Beat Sync', group: 'Audio',
      keywords: 'beat sync bpm rhythm music markers tempo',
      body: <>
        <Num label="BPM" value={bpm} set={(v) => setBpm(Math.round(v))} min={40} max={240} />
        <Num label="Beats" value={beats} set={(v) => setBeats(Math.round(v))} min={1} max={128} />
        <AddBtn label="Add Beat Markers" onClick={addBeatMarkers} />
      </>,
    },
  ];

  const searching = query.trim().length > 0;
  const q = query.trim().toLowerCase();
  const shown = sections.filter((s) =>
    (groupFilter === 'All' || s.group === groupFilter) &&
    (!q || `${s.title} ${s.group} ${s.keywords}`.toLowerCase().includes(q)),
  );

  const clearFilters = () => { setQuery(''); setGroupFilter('All'); };

  return (
    <section className="card flex w-full flex-col gap-2.5 p-4" aria-label="Pro tools">
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-50">Pro Tools</h2>
        <span className="rounded-full bg-gray-900 px-2.5 py-1 text-[11px] font-bold text-white dark:bg-gray-100 dark:text-gray-900">{PRO_FEATURES.length} tools</span>
      </header>

      <div className="relative">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <input
          value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tools…" aria-label="Search pro tools"
          className={`${inputCls} pl-8 pr-8`}
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-[15px] font-bold leading-none text-gray-400 transition hover:text-gray-700 dark:text-gray-500 dark:hover:text-gray-200">
            ×
          </button>
        )}
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Filter by group">
        {['All', ...GROUPS].map((g) => (
          <button
            key={g} type="button" onClick={() => setGroupFilter(g)} aria-pressed={groupFilter === g}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
              groupFilter === g
                ? 'border-gray-900 bg-gray-900 text-white dark:border-gray-100 dark:bg-gray-100 dark:text-gray-900'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-gray-600'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {status && (
        <p role="status" className="flex items-center gap-1.5 truncate rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
            <path d="M4 12.5 9.5 18 20 6" />
          </svg>
          <span className="truncate">Added: {status}</span>
        </p>
      )}

      <div className="flex max-h-[640px] flex-col gap-4 overflow-y-auto pr-1">
        {shown.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center dark:border-[#26282E]">
            <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400">
              No tools match{query.trim() ? ` “${query.trim()}”` : ''}.
            </p>
            <button type="button" onClick={clearFilters}
              className="mt-2 text-[12px] font-bold text-green-700 transition hover:text-green-800 dark:text-green-400 dark:hover:text-green-300">
              Clear search
            </button>
          </div>
        ) : GROUPS.map((group) => {
          const items = shown.filter((s) => s.group === group);
          if (!items.length) return null;
          return (
            <div key={group} className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 px-0.5 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                {group}
                <span className="h-px flex-1 bg-gray-200 dark:bg-[#181A1F]" aria-hidden="true" />
                <span className="tabular-nums">{items.length}</span>
              </h3>
              {items.map((s) => (
                <Section
                  key={s.id} id={s.id} title={s.title} tag={s.tag}
                  open={searching || open === s.id}
                  onToggle={() => setOpen(open === s.id ? '' : s.id)}
                >
                  {s.body}
                </Section>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
