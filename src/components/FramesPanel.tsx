import { useId, useMemo, useState, type ReactNode } from 'react';

/**
 * FramesPanel — 16 borders / frames / mobile-layer / guide overlays for a
 * 9:16 (1080×1920) stage, each with a live mini preview.
 *
 * Wiring:
 *   <FramesPanel onApply={(sel) => setFrame(sel)} />
 * Optional controlled id, same pattern as TransitionsPanel:
 *   <FramesPanel frame={frameId} setFrame={setFrameId} onApply={...} />
 *
 * Rendering the chosen frame on the real stage (preview or export preview):
 *   <div className="relative aspect-[9/16] overflow-hidden">
 *     <video … />
 *     <FrameOverlay selection={sel} />
 *   </div>
 * FrameOverlay is a pointer-events-none SVG in 1080×1920 coordinates, so
 * border widths scale proportionally at any preview size. `width`/`radius`
 * in a FrameSelection are px at 1080 wide; `inset` is % of frame width.
 * Guide-category frames carry `guideOnly: true` — show them while editing,
 * never burn them into an export.
 */

export type FrameId =
  // Borders
  | 'solid-border'
  | 'rounded-border'
  | 'double-border'
  | 'dashed-border'
  | 'gradient-border'
  // Frames
  | 'corner-brackets'
  | 'inset-frame'
  | 'letterbox-bars'
  | 'vignette-frame'
  // Mobile layer
  | 'phone-frame'
  | 'mobile-zoom-out'
  | 'tablet-frame'
  | 'browser-frame'
  // Guides (editor only)
  | 'safe-zone-guide'
  | 'thirds-guide'
  | 'centre-face-guide';

export type FrameCategory = 'Borders' | 'Frames' | 'Mobile Layer' | 'Guides';

export interface FrameDef {
  id: FrameId;
  name: string;
  description: string;
  category: FrameCategory;
  /** Editor-only guide — must not be burned into an export. */
  guideOnly?: boolean;
  defaultColor: string;
  /** Border stroke px at 1080 wide (letterbox: bar height = width × 9). */
  defaultWidth: number;
  /** Corner radius px at 1080 wide. */
  defaultRadius: number;
  /** Inset from the stage edge, % of frame width. */
  defaultInset: number;
  defaultOpacity: number;
}

/** Everything the stage / exporter needs to draw one frame. */
export interface FrameSelection {
  id: FrameId;
  name: string;
  category: FrameCategory;
  guideOnly: boolean;
  color: string;
  width: number;
  radius: number;
  inset: number;
  opacity: number;
}

export const FRAMES: FrameDef[] = [
  // Borders
  { id: 'solid-border', name: 'Solid Border', description: 'Clean single line around the full frame.', category: 'Borders', defaultColor: '#FFFFFF', defaultWidth: 8, defaultRadius: 0, defaultInset: 0, defaultOpacity: 1 },
  { id: 'rounded-border', name: 'Rounded Border', description: 'Soft rounded corners, card-like edge.', category: 'Borders', defaultColor: '#FF8A50', defaultWidth: 10, defaultRadius: 72, defaultInset: 1.5, defaultOpacity: 1 },
  { id: 'double-border', name: 'Double Line', description: 'Thick outer line with a fine inner line.', category: 'Borders', defaultColor: '#FFFFFF', defaultWidth: 9, defaultRadius: 24, defaultInset: 1.5, defaultOpacity: 1 },
  { id: 'dashed-border', name: 'Dashed Border', description: 'Rounded dashes — coupon / cut-out feel.', category: 'Borders', defaultColor: '#FF8A50', defaultWidth: 9, defaultRadius: 36, defaultInset: 2, defaultOpacity: 1 },
  { id: 'gradient-border', name: 'Gradient Border', description: 'ATLAS orange melting into warm gold.', category: 'Borders', defaultColor: '#FF8A50', defaultWidth: 12, defaultRadius: 48, defaultInset: 1, defaultOpacity: 1 },
  // Frames
  { id: 'corner-brackets', name: 'Corner Brackets', description: 'Camera-focus corners, centre stays clean.', category: 'Frames', defaultColor: '#FF8A50', defaultWidth: 11, defaultRadius: 0, defaultInset: 4, defaultOpacity: 1 },
  { id: 'inset-frame', name: 'Inset Frame', description: 'Editorial inner frame with corner dots.', category: 'Frames', defaultColor: '#FFFFFF', defaultWidth: 5, defaultRadius: 16, defaultInset: 5, defaultOpacity: 0.95 },
  { id: 'letterbox-bars', name: 'Letterbox Bars', description: 'Cinematic top + bottom bars for title space.', category: 'Frames', defaultColor: '#000000', defaultWidth: 14, defaultRadius: 0, defaultInset: 0, defaultOpacity: 1 },
  { id: 'vignette-frame', name: 'Soft Vignette', description: 'Edges darken, face in the centre pops.', category: 'Frames', defaultColor: '#000000', defaultWidth: 10, defaultRadius: 0, defaultInset: 0, defaultOpacity: 0.55 },
  // Mobile layer
  { id: 'phone-frame', name: 'Phone Frame', description: 'Device frame with island, buttons, home bar.', category: 'Mobile Layer', defaultColor: '#FF8A50', defaultWidth: 10, defaultRadius: 96, defaultInset: 0, defaultOpacity: 1 },
  { id: 'mobile-zoom-out', name: 'Mobile Zoom-Out', description: 'Phone layer on cream with zoom corner guides.', category: 'Mobile Layer', defaultColor: '#FF8A50', defaultWidth: 10, defaultRadius: 84, defaultInset: 0, defaultOpacity: 1 },
  { id: 'tablet-frame', name: 'Tablet Frame', description: 'Wider device frame for screen / class content.', category: 'Mobile Layer', defaultColor: '#FFFFFF', defaultWidth: 10, defaultRadius: 56, defaultInset: 0, defaultOpacity: 1 },
  { id: 'browser-frame', name: 'Browser Frame', description: 'Tab bar with dots + address pill on top.', category: 'Mobile Layer', defaultColor: '#FFFFFF', defaultWidth: 6, defaultRadius: 36, defaultInset: 2, defaultOpacity: 1 },
  // Guides
  { id: 'safe-zone-guide', name: 'Safe Zone Guide', description: 'FB / YT / TikTok UI danger zones. Guide only.', category: 'Guides', guideOnly: true, defaultColor: '#4CC9A0', defaultWidth: 5, defaultRadius: 12, defaultInset: 0, defaultOpacity: 0.95 },
  { id: 'thirds-guide', name: 'Rule of Thirds', description: 'Thirds grid for face + card placement. Guide only.', category: 'Guides', guideOnly: true, defaultColor: '#FFFFFF', defaultWidth: 4, defaultRadius: 0, defaultInset: 0, defaultOpacity: 0.8 },
  { id: 'centre-face-guide', name: 'Centre + Face Guide', description: 'Centre cross, face oval, subtitle band. Guide only.', category: 'Guides', guideOnly: true, defaultColor: '#6CA8F5', defaultWidth: 5, defaultRadius: 0, defaultInset: 0, defaultOpacity: 0.95 },
];

const BY_ID = new Map<FrameId, FrameDef>(FRAMES.map((f) => [f.id, f]));

export function isFrameId(value: string): value is FrameId {
  return BY_ID.has(value as FrameId);
}

/** Look up a frame; unknown ids (old saved projects) fall back to Solid Border. */
export function getFrame(id: string): FrameDef {
  return BY_ID.get(id as FrameId) ?? BY_ID.get('solid-border')!;
}

/** A ready-to-apply selection built from a frame's defaults + overrides. */
export function getFrameSelection(
  id: string,
  overrides: Partial<Omit<FrameSelection, 'id' | 'name' | 'category' | 'guideOnly'>> = {},
): FrameSelection {
  const def = getFrame(id);
  return {
    id: def.id,
    name: def.name,
    category: def.category,
    guideOnly: !!def.guideOnly,
    color: overrides.color ?? def.defaultColor,
    width: overrides.width ?? def.defaultWidth,
    radius: overrides.radius ?? def.defaultRadius,
    inset: overrides.inset ?? def.defaultInset,
    opacity: overrides.opacity ?? def.defaultOpacity,
  };
}

const W = 1080;
const H = 1920;

/**
 * The frame itself, as an SVG overlay in 1080×1920 coordinates.
 * Drop inside any relative 9:16 stage; it never blocks pointer events.
 */
export function FrameOverlay({
  selection,
  className = '',
}: {
  selection: FrameSelection;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { id, color, width, radius, inset, opacity } = selection;
  const i = (inset / 100) * W;
  const rect = { x: i, y: i, width: W - 2 * i, height: H - 2 * i, rx: radius };
  const label = {
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: 2,
  } as const;

  // Phone / tablet geometry (margin shrinks as inset grows).
  const device = (mx: number, my: number, rx: number) => ({
    x: mx,
    y: my,
    width: W - 2 * mx,
    height: H - 2 * my,
    rx: Math.max(radius, rx),
  });
  const outsidePath = (d: { x: number; y: number; width: number; height: number; rx: number }) =>
    `M0 0H${W}V${H}H0Z M${d.x + d.rx} ${d.y}H${d.x + d.width - d.rx}` +
    `A${d.rx} ${d.rx} 0 0 1 ${d.x + d.width} ${d.y + d.rx}V${d.y + d.height - d.rx}` +
    `A${d.rx} ${d.rx} 0 0 1 ${d.x + d.width - d.rx} ${d.y + d.height}H${d.x + d.rx}` +
    `A${d.rx} ${d.rx} 0 0 1 ${d.x} ${d.y + d.height - d.rx}V${d.y + d.rx}` +
    `A${d.rx} ${d.rx} 0 0 1 ${d.x + d.rx} ${d.y}Z`;

  let body: ReactNode = null;
  switch (id) {
    case 'solid-border':
    case 'rounded-border':
      body = <rect {...rect} fill="none" stroke={color} strokeWidth={width} />;
      break;
    case 'double-border': {
      const gap = width * 2.4;
      body = (
        <>
          <rect {...rect} fill="none" stroke={color} strokeWidth={width} />
          <rect
            x={i + gap} y={i + gap} width={W - 2 * (i + gap)} height={H - 2 * (i + gap)}
            rx={Math.max(0, radius - gap)} fill="none" stroke={color} strokeWidth={width * 0.5}
          />
        </>
      );
      break;
    }
    case 'dashed-border':
      body = (
        <rect {...rect} fill="none" stroke={color} strokeWidth={width}
          strokeDasharray={`${width * 4} ${width * 2.6}`} strokeLinecap="round" />
      );
      break;
    case 'gradient-border':
      body = (
        <>
          <defs>
            <linearGradient id={`fg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={color} />
              <stop offset="100%" stopColor="#FFD166" />
            </linearGradient>
          </defs>
          <rect {...rect} fill="none" stroke={`url(#fg-${uid})`} strokeWidth={width} />
        </>
      );
      break;
    case 'corner-brackets': {
      const len = 190;
      const sw = width * 1.5;
      const corners: Array<[number, number, number, number]> = [
        [i, i, 1, 1], [W - i, i, -1, 1], [i, H - i, 1, -1], [W - i, H - i, -1, -1],
      ];
      body = corners.map(([x, y, sx, sy], n) => (
        <path key={n} d={`M${x + sx * len} ${y}H${x}V${y + sy * len}`} fill="none"
          stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
      ));
      break;
    }
    case 'inset-frame': {
      const gap = 16;
      const dots: Array<[number, number]> = [[i, i], [W - i, i], [i, H - i], [W - i, H - i]];
      body = (
        <>
          <rect {...rect} fill="none" stroke={color} strokeWidth={width} />
          <rect x={i + gap} y={i + gap} width={W - 2 * (i + gap)} height={H - 2 * (i + gap)}
            rx={Math.max(0, radius - gap)} fill="none" stroke={color} strokeWidth={Math.max(2, width * 0.4)} opacity={0.6} />
          {dots.map(([x, y], n) => <circle key={n} cx={x} cy={y} r={width * 1.6} fill={color} />)}
        </>
      );
      break;
    }
    case 'letterbox-bars': {
      const bar = width * 9;
      body = (
        <>
          <rect x={0} y={0} width={W} height={bar} fill={color} />
          <rect x={0} y={H - bar} width={W} height={bar} fill={color} />
        </>
      );
      break;
    }
    case 'vignette-frame':
      body = (
        <>
          <defs>
            <radialGradient id={`fv-${uid}`} cx="0.5" cy="0.46" r="0.75">
              <stop offset="52%" stopColor={color} stopOpacity={0} />
              <stop offset="100%" stopColor={color} stopOpacity={1} />
            </radialGradient>
          </defs>
          <rect x={0} y={0} width={W} height={H} fill={`url(#fv-${uid})`} />
        </>
      );
      break;
    case 'phone-frame': {
      const d = device(64 + i * 0.5, 110, 96);
      body = (
        <>
          <path d={outsidePath(d)} fill="rgba(0,0,0,0.45)" fillRule="evenodd" />
          <rect {...d} fill="none" stroke="#111827" strokeWidth={width * 2.4} />
          <rect x={d.x + 16} y={d.y + 16} width={d.width - 32} height={d.height - 32}
            rx={d.rx - 16} fill="none" stroke={color} strokeWidth={Math.max(2, width * 0.45)} opacity={0.85} />
          {/* Dynamic island + side buttons + home bar */}
          <rect x={W / 2 - 105} y={d.y + 34} width={210} height={52} rx={26} fill="#111827" />
          <rect x={d.x - width * 1.5} y={d.y + 330} width={width * 0.8} height={150} rx={8} fill="#111827" />
          <rect x={d.x + d.width + width * 0.7} y={d.y + 400} width={width * 0.8} height={220} rx={8} fill="#111827" />
          <rect x={W / 2 - 120} y={d.y + d.height - 52} width={240} height={14} rx={7} fill="#FFFFFF" opacity={0.9} />
        </>
      );
      break;
    }
    case 'mobile-zoom-out': {
      const d = device(150 + i * 0.5, 300, 84);
      const gx = 56;
      const gy = 150;
      const len = 120;
      const guides: Array<[number, number, number, number]> = [
        [gx, gy, 1, 1], [W - gx, gy, -1, 1], [gx, H - gy, 1, -1], [W - gx, H - gy, -1, -1],
      ];
      body = (
        <>
          <path d={outsidePath(d)} fill="#F3EAD8" fillRule="evenodd" />
          {guides.map(([x, y, sx, sy], n) => (
            <path key={n} d={`M${x + sx * len} ${y}H${x}V${y + sy * len}`} fill="none"
              stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          <rect {...d} fill="none" stroke="#111827" strokeWidth={width * 2.2} />
          <rect x={W / 2 - 80} y={d.y + 30} width={160} height={16} rx={8} fill="#111827" />
          <rect x={W / 2 - 110} y={d.y + d.height - 48} width={220} height={13} rx={6.5} fill="#FFFFFF" opacity={0.9} />
          <rect x={W / 2 - 90} y={H - 92} width={180} height={14} rx={7} fill="#94A3B8" />
        </>
      );
      break;
    }
    case 'tablet-frame': {
      const d = device(48 + i * 0.5, 200, 56);
      body = (
        <>
          <path d={outsidePath(d)} fill="rgba(0,0,0,0.45)" fillRule="evenodd" />
          <rect {...d} fill="none" stroke="#111827" strokeWidth={width * 2.6} />
          <rect x={d.x + 18} y={d.y + 18} width={d.width - 36} height={d.height - 36}
            rx={d.rx - 18} fill="none" stroke={color} strokeWidth={Math.max(2, width * 0.45)} opacity={0.85} />
          <circle cx={W / 2} cy={d.y + 52} r={13} fill="#111827" />
          <circle cx={W / 2} cy={d.y + 52} r={5} fill="#3B82F6" />
          <rect x={W / 2 - 110} y={d.y + d.height - 50} width={220} height={13} rx={6.5} fill="#FFFFFF" opacity={0.9} />
        </>
      );
      break;
    }
    case 'browser-frame': {
      const barH = 124;
      body = (
        <>
          <rect {...rect} fill="none" stroke={color} strokeWidth={width} />
          <path
            d={`M${i} ${i + radius}A${radius} ${radius} 0 0 1 ${i + radius} ${i}H${W - i - radius}` +
              `A${radius} ${radius} 0 0 1 ${W - i} ${i + radius}V${i + barH}H${i}Z`}
            fill="rgba(17,24,39,0.92)"
          />
          {[0, 1, 2].map((n) => (
            <circle key={n} cx={i + 52 + n * 52} cy={i + barH / 2} r={17}
              fill={['#F06A70', '#F5B95C', '#4CC9A0'][n]} />
          ))}
          <rect x={i + 220} y={i + barH / 2 - 30} width={W - 2 * i - 280} height={60} rx={30} fill="rgba(255,255,255,0.14)" />
          <rect x={i + 252} y={i + barH / 2 - 9} width={300} height={18} rx={9} fill="rgba(255,255,255,0.55)" />
        </>
      );
      break;
    }
    case 'safe-zone-guide': {
      // Strictest FB/YT/TikTok combination (see SafeZoneOverlay presets).
      const top = H * 0.13;
      const bottom = H * 0.21;
      const left = W * 0.06;
      const right = W * 0.16;
      const danger = 'rgba(240,106,112,0.20)';
      body = (
        <>
          <rect x={0} y={0} width={W} height={top} fill={danger} />
          <rect x={0} y={H - bottom} width={W} height={bottom} fill={danger} />
          <rect x={W - right} y={top} width={right} height={H - top - bottom} fill={danger} />
          <rect x={left} y={top} width={W - left - right} height={H - top - bottom}
            rx={radius} fill="none" stroke={color} strokeWidth={width}
            strokeDasharray={`${width * 4} ${width * 2.6}`} />
          <text x={left + 24} y={top + 52} fill={color} style={label}>SAFE</text>
          <text x={W / 2} y={H - bottom + 58} fill="#F06A70" textAnchor="middle" style={label}>CAPTION / CTA</text>
          <text x={W - right / 2} y={H / 2} fill="#F06A70" textAnchor="middle"
            transform={`rotate(-90 ${W - right / 2} ${H / 2})`} style={label}>ACTIONS</text>
        </>
      );
      break;
    }
    case 'thirds-guide':
      body = (
        <>
          {[W / 3, (2 * W) / 3].map((x) => (
            <line key={`v${x}`} x1={x} y1={0} x2={x} y2={H} stroke={color}
              strokeWidth={width} strokeDasharray={`${width * 5} ${width * 3.5}`} />
          ))}
          {[H / 3, (2 * H) / 3].map((y) => (
            <line key={`h${y}`} x1={0} y1={y} x2={W} y2={y} stroke={color}
              strokeWidth={width} strokeDasharray={`${width * 5} ${width * 3.5}`} />
          ))}
          {[W / 3, (2 * W) / 3].map((x) =>
            [H / 3, (2 * H) / 3].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={width * 2.4} fill={color} />
            )),
          )}
        </>
      );
      break;
    case 'centre-face-guide': {
      const subY = H * 0.665;
      body = (
        <>
          <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke={color} strokeWidth={width}
            strokeDasharray={`${width * 5} ${width * 3.5}`} />
          <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke={color} strokeWidth={width}
            strokeDasharray={`${width * 5} ${width * 3.5}`} opacity={0.55} />
          <ellipse cx={W / 2} cy={640} rx={300} ry={385} fill="rgba(108,168,245,0.08)"
            stroke={color} strokeWidth={width} strokeDasharray={`${width * 4} ${width * 2.6}`} />
          <text x={W / 2} y={320} fill={color} textAnchor="middle" style={label}>FACE</text>
          <rect x={W * 0.08} y={subY} width={W * 0.72} height={H * 0.11} rx={16}
            fill="rgba(245,185,92,0.10)" stroke="#F5B95C" strokeWidth={width}
            strokeDasharray={`${width * 4} ${width * 2.6}`} />
          <text x={W * 0.44} y={subY + H * 0.11 + 52} fill="#F5B95C" textAnchor="middle" style={label}>SUBTITLE</text>
        </>
      );
      break;
    }
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      style={{ opacity }}
    >
      {body}
    </svg>
  );
}

/** Mini 9:16 stage used by every card + the selected preview. */
function StagePreview({ selection }: { selection: FrameSelection }) {
  return (
    <span className="relative block aspect-[9/16] w-full overflow-hidden rounded-lg bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900">
      {/* Speaker silhouette */}
      <span className="absolute inset-x-[22%] top-[13%] bottom-[16%] flex flex-col items-center" aria-hidden="true">
        <span className="aspect-square h-[34%] shrink-0 rounded-full bg-slate-200 ring-2 ring-white/70" />
        <span className="mt-[7%] h-[58%] w-full rounded-t-full bg-slate-900/85" />
      </span>
      {/* Subtitle bars */}
      <span className="absolute inset-x-3 bottom-[9%] space-y-1" aria-hidden="true">
        <span className="mx-auto block h-1.5 w-4/5 rounded-full bg-white" />
        <span className="mx-auto block h-1.5 w-3/5 rounded-full bg-emerald-400" />
      </span>
      <FrameOverlay selection={selection} />
    </span>
  );
}

export interface FramesPanelProps {
  /** Currently applied frame id (controlled). */
  frame?: string;
  setFrame?: (frame: string) => void;
  /** Fired on card click, on every control change, and on Apply. */
  onApply?: (selection: FrameSelection) => void;
  /** Seed selection (id + tweaks) when uncontrolled. */
  initial?: Partial<FrameSelection>;
}

const CATEGORIES: Array<'All' | FrameCategory> = ['All', 'Borders', 'Frames', 'Mobile Layer', 'Guides'];
const SWATCHES = ['#FFFFFF', '#000000', '#FF8A50', '#793CD5', '#4CC9A0', '#F5B95C'];

interface FrameSettings { width: number; radius: number; inset: number }
const defaultSettings = (): Record<FrameId, FrameSettings> =>
  Object.fromEntries(
    FRAMES.map((f) => [f.id, { width: f.defaultWidth, radius: f.defaultRadius, inset: f.defaultInset }]),
  ) as Record<FrameId, FrameSettings>;

export default function FramesPanel({ frame, setFrame, onApply, initial }: FramesPanelProps) {
  const [internal, setInternal] = useState<FrameId>(() =>
    frame && isFrameId(frame) ? frame : initial?.id && isFrameId(initial.id) ? initial.id : 'rounded-border',
  );
  const [settings, setSettings] = useState<Record<FrameId, FrameSettings>>(() => {
    const base = defaultSettings();
    if (initial?.id && isFrameId(initial.id)) {
      base[initial.id] = {
        width: initial.width ?? base[initial.id].width,
        radius: initial.radius ?? base[initial.id].radius,
        inset: initial.inset ?? base[initial.id].inset,
      };
    }
    return base;
  });
  const [color, setColor] = useState(() => initial?.color ?? getFrame(internal).defaultColor);
  const [opacity, setOpacity] = useState(() => initial?.opacity ?? getFrame(internal).defaultOpacity);
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>('All');

  const selected: FrameId = frame && isFrameId(frame) ? frame : internal;
  const selectedDef = getFrame(selected);

  const selectionFor = (id: FrameId, c = color, o = opacity, s = settings): FrameSelection =>
    getFrameSelection(id, { color: c, opacity: o, ...s[id] });
  const selectedSelection = selectionFor(selected);

  const visible = useMemo(
    () => (filter === 'All' ? FRAMES : FRAMES.filter((f) => f.category === filter)),
    [filter],
  );

  const apply = (id: FrameId) => {
    const def = getFrame(id);
    // Switching frame adopts its preset colour/opacity; re-clicking keeps tweaks.
    const nextColor = id === selected ? color : def.defaultColor;
    const nextOpacity = id === selected ? opacity : def.defaultOpacity;
    setInternal(id);
    setColor(nextColor);
    setOpacity(nextOpacity);
    setFrame?.(id);
    onApply?.(selectionFor(id, nextColor, nextOpacity));
  };

  const update = (patch: Partial<FrameSettings> & { color?: string; opacity?: number }) => {
    const nextSettings = { ...settings, [selected]: { ...settings[selected], ...patch } };
    const nextColor = patch.color ?? color;
    const nextOpacity = patch.opacity ?? opacity;
    setSettings(nextSettings);
    setColor(nextColor);
    setOpacity(nextOpacity);
    onApply?.(selectionFor(selected, nextColor, nextOpacity, nextSettings));
  };

  const slider = (
    labelText: string,
    value: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onChange: (v: number) => void,
  ) => (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {labelText}
        </span>
        <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-200">{format(value)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${selectedDef.name} ${labelText}`}
        className="w-full cursor-pointer accent-[#FF8A50]"
      />
    </div>
  );

  return (
    <section className="card p-4" aria-label="Frames and borders">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">Frames &amp; Borders · ফ্রেম</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Border, mobile layer ar guide — tap korlei preview-te boshe.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
          {selectedDef.name}
          {selectedDef.guideOnly ? ' · guide' : ''}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Frame category">
        {CATEGORIES.map((cat) => (
          <button
            key={cat} type="button" role="tab" aria-selected={filter === cat}
            onClick={() => setFilter(cat)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              filter === cat
                ? 'bg-[#FF8A50] text-[#20140D]'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10'
            }`}
          >
            {cat}
            <span className="ml-1 tabular-nums opacity-70">
              {cat === 'All' ? FRAMES.length : FRAMES.filter((f) => f.category === cat).length}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Choose a frame">
        {visible.map((option) => {
          const isSelected = option.id === selected;
          const preview = isSelected
            ? selectedSelection
            : getFrameSelection(option.id, { ...settings[option.id] });
          return (
            <button
              key={option.id} type="button" onClick={() => apply(option.id)}
              aria-pressed={isSelected} title={option.description}
              aria-label={`Apply ${option.name}`}
              className={`min-w-0 rounded-xl border bg-white p-2 text-left transition dark:bg-[#14161A] ${
                isSelected
                  ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/30'
                  : 'border-gray-200 hover:border-gray-300 dark:border-[#26282E] dark:hover:border-[#3a3d45]'
              }`}
            >
              <span className="relative block">
                <StagePreview selection={preview} />
                {isSelected && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-[#FF8A50] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#20140D]">
                    Active
                  </span>
                )}
                {option.guideOnly && (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Guide
                  </span>
                )}
              </span>
              <span className={`mt-2 block px-0.5 text-xs font-bold leading-tight ${isSelected ? 'text-orange-700 dark:text-orange-300' : 'text-gray-900 dark:text-gray-100'}`}>
                {option.name}
              </span>
              <span className="mt-0.5 block px-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected frame: larger preview + live controls; every change fires onApply. */}
      <div className="mt-4 flex gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-[#26282E] dark:bg-white/[0.03]">
        <div className="w-20 shrink-0 sm:w-24">
          <StagePreview selection={selectedSelection} />
          <p className="mt-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            {selectedDef.category}
          </p>
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Colour
            </span>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch} type="button" title={swatch} aria-label={`Colour ${swatch}`}
                  aria-pressed={color.toLowerCase() === swatch.toLowerCase()}
                  onClick={() => update({ color: swatch })}
                  className={`h-6 w-6 rounded-full border transition ${
                    color.toLowerCase() === swatch.toLowerCase()
                      ? 'ring-2 ring-[#FF8A50] ring-offset-1 dark:ring-offset-[#14161A]'
                      : 'border-gray-300 dark:border-white/20'
                  }`}
                  style={{ background: swatch }}
                />
              ))}
              <input
                type="color" value={color} aria-label="Custom frame colour"
                onChange={(e) => update({ color: e.target.value })}
                className="h-6 w-9 cursor-pointer rounded border border-gray-300 bg-transparent p-0 dark:border-white/20"
              />
              <span className="text-[11px] font-semibold uppercase tabular-nums text-gray-500 dark:text-gray-400">
                {color}
              </span>
            </div>
          </div>
          {slider('Width', settings[selected].width, 2, 28, 1, (v) => `${v}px`, (v) => update({ width: v }))}
          {slider('Corner radius', settings[selected].radius, 0, 140, 2, (v) => `${v}px`, (v) => update({ radius: v }))}
          {slider('Inset', settings[selected].inset, 0, 8, 0.5, (v) => `${v}%`, (v) => update({ inset: v }))}
          {slider('Opacity', Math.round(opacity * 100), 15, 100, 1, (v) => `${v}%`, (v) => update({ opacity: v / 100 }))}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <p className="min-w-0 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
              {selectedDef.guideOnly
                ? 'Guide only — export-e burn hobe na.'
                : `${selectedDef.name} · ${settings[selected].width}px · inset ${settings[selected].inset}%`}
            </p>
            <button
              type="button" onClick={() => apply(selected)}
              className="shrink-0 rounded-lg bg-[#FF8A50] px-3.5 py-1.5 text-xs font-bold text-[#20140D] transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
