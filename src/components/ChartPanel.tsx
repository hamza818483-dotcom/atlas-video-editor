import { useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/**
 * ChartPanel — bar / line / pie chart builder with an animated SVG preview.
 *
 * Data is edited row by row (label + value + colour) or pasted in bulk as
 * "Label: value" lines (Bengali digits ০-৯ are understood). The preview
 * animates on mount, on type switch, and whenever Replay is pressed:
 * bars grow from the baseline, the line draws itself, pie slices pop in
 * one by one. prefers-reduced-motion turns the entrance animation off.
 *
 * onAdd follows the CanvasStage/ProPanel shape: onAdd(title, chart).
 * A parent that only wants a timeline clip title can pass its usual
 * (title: string) => void handler unchanged; a parent that wants the
 * chart itself reads the second argument, which carries the data plus a
 * standalone animated `svg` string (inline it, or use it as an <img>
 * data URI / overlay). An `atlas-chart` CustomEvent with the same
 * selection as detail is also dispatched, mirroring GraphicsPanel.
 */

export type ChartType = 'bar' | 'line' | 'pie';

export interface ChartDatum {
  label: string;
  value: number;
  color: string;
}

export interface ChartSelection {
  id: string;
  kind: 'chart';
  type: ChartType;
  /** Timeline-clip friendly title, e.g. "Bar Chart — Subject Marks". */
  title: string;
  /** Heading drawn on the chart itself (may be empty). */
  heading: string;
  data: ChartDatum[];
  /** Suffix appended to values, e.g. "%" or " marks". */
  unit: string;
  showValues: boolean;
  showLabels: boolean;
  /** Pie only: render as a ring with the total in the middle. */
  donut: boolean;
  /** Line only: smooth curve instead of straight segments. */
  smooth: boolean;
  /** Entrance animation length in milliseconds. */
  animateMs: number;
  /** Suggested on-timeline clip length in seconds. */
  duration: number;
  /** Standalone SVG markup (white card, entrance animation embedded). */
  svg: string;
  width: number;
  height: number;
}

export interface ChartPanelProps {
  onAdd: (title: string, chart: ChartSelection) => void;
  defaultType?: ChartType;
  initialHeading?: string;
  initialData?: ChartDatum[];
  className?: string;
}

export const CHART_WIDTH = 640;
export const CHART_HEIGHT = 400;

const PALETTE = [
  '#FF8A50', '#2A9D8F', '#4C78A8', '#D9A441',
  '#7C5CBF', '#C65D7B', '#5B8C5A', '#64748B',
];

const TYPE_META: { id: ChartType; name: string; bn: string }[] = [
  { id: 'bar', name: 'Bar', bn: 'বার' },
  { id: 'line', name: 'Line', bn: 'লাইন' },
  { id: 'pie', name: 'Pie', bn: 'পাই' },
];

interface Row {
  id: number;
  label: string;
  /** Raw text so "-", "1." etc. can be typed; parsed on use. */
  value: string;
  color: string;
}

const PRESETS: { name: string; type: ChartType; heading: string; unit: string; data: [string, number][] }[] = [
  {
    name: 'Subject marks', type: 'bar', heading: 'Subject Marks', unit: '',
    data: [['Biology', 92], ['Chemistry', 85], ['Physics', 78], ['English', 88]],
  },
  {
    name: 'Study hours', type: 'line', heading: 'Study Hours', unit: ' h',
    data: [['Sat', 4], ['Sun', 5], ['Mon', 3], ['Tue', 6], ['Wed', 5], ['Thu', 7], ['Fri', 2]],
  },
  {
    name: 'Mark share', type: 'pie', heading: 'Mark Share', unit: '%',
    data: [['MCQ', 30], ['CQ', 50], ['Practical', 20]],
  },
];

let rowSeq = 0;
const makeRow = (label: string, value: number | string, i: number, color?: string): Row => ({
  id: ++rowSeq,
  label,
  value: String(value),
  color: color ?? PALETTE[i % PALETTE.length],
});

/** Bengali digits -> ASCII, then parse; NaN when not a number. */
export function parseChartValue(raw: string): number {
  const ascii = raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).trim();
  if (ascii === '' || ascii === '-' || ascii === '.') return NaN;
  return Number(ascii);
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '–';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ------------------------------------------------------------------ */
/* Geometry shared by the React preview and the standalone SVG string  */
/* ------------------------------------------------------------------ */

interface Plot {
  left: number; right: number; top: number; bottom: number;
  min: number; max: number; ticks: number[];
  y: (v: number) => number;
  slot: (i: number, n: number) => { cx: number; slotW: number };
}

function makePlot(data: ChartDatum[], hasHeading: boolean): Plot {
  const left = 56, right = CHART_WIDTH - 24;
  const top = hasHeading ? 64 : 36, bottom = CHART_HEIGHT - 48;
  const values = data.map((d) => d.value);
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (max === min) max = min + 1;
  const pad = (max - min) * 0.12;
  max += pad;
  if (min < 0) min -= pad;
  const y = (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const ticks = [0, 1, 2, 3, 4].map((i) => min + ((max - min) * i) / 4);
  const slot = (i: number, n: number) => {
    const slotW = (right - left) / Math.max(n, 1);
    return { cx: left + slotW * (i + 0.5), slotW };
  };
  return { left, right, top, bottom, min, max, ticks, y, slot };
}

interface Slice { d: string; midAngle: number; pct: number }

function pieSlices(data: ChartDatum[], donut: boolean): { slices: Slice[]; total: number; cx: number; cy: number; r: number } {
  const cx = 212, cy = 212, r = 138, inner = donut ? 80 : 0;
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const slices: Slice[] = [];
  let angle = -Math.PI / 2;
  for (const d of data) {
    const frac = total > 0 ? Math.max(0, d.value) / total : 0;
    const sweep = frac * Math.PI * 2;
    const a0 = angle, a1 = angle + sweep;
    angle = a1;
    if (frac <= 0) { slices.push({ d: '', midAngle: a0, pct: 0 }); continue; }
    const pt = (a: number, rad: number) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
    const large = sweep > Math.PI ? 1 : 0;
    let dPath: string;
    if (frac >= 0.9999) {
      // Full circle: two half arcs (a single arc to itself draws nothing).
      dPath = donut
        ? `M ${pt(a0, r)} A ${r} ${r} 0 1 1 ${pt(a0 + Math.PI, r)} A ${r} ${r} 0 1 1 ${pt(a0, r)} ` +
          `M ${pt(a0, inner)} A ${inner} ${inner} 0 1 0 ${pt(a0 + Math.PI, inner)} A ${inner} ${inner} 0 1 0 ${pt(a0, inner)} Z`
        : `M ${pt(a0, r)} A ${r} ${r} 0 1 1 ${pt(a0 + Math.PI, r)} A ${r} ${r} 0 1 1 ${pt(a0, r)} Z`;
    } else if (donut) {
      dPath =
        `M ${pt(a0, r)} A ${r} ${r} 0 ${large} 1 ${pt(a1, r)} ` +
        `L ${pt(a1, inner)} A ${inner} ${inner} 0 ${large} 0 ${pt(a0, inner)} Z`;
    } else {
      dPath = `M ${cx} ${cy} L ${pt(a0, r)} A ${r} ${r} 0 ${large} 1 ${pt(a1, r)} Z`;
    }
    slices.push({ d: dPath, midAngle: a0 + sweep / 2, pct: frac * 100 });
  }
  return { slices, total, cx, cy, r };
}

function linePath(points: { x: number; y: number }[], smooth: boolean): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (!smooth) return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  // Catmull-Rom -> cubic Bezier.
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Standalone animated SVG (what onAdd hands to the parent)            */
/* ------------------------------------------------------------------ */

const SVG_STYLE = `
.chart-bar{transform-box:fill-box;animation:chart-grow var(--chart-dur,.7s) cubic-bezier(.2,.8,.2,1) both}
.chart-line{stroke-dasharray:1;stroke-dashoffset:1;animation:chart-draw calc(var(--chart-dur,.7s)*1.15) ease-out both}
.chart-area{animation:chart-fade var(--chart-dur,.7s) ease-out both}
.chart-dot{transform-box:fill-box;transform-origin:center;animation:chart-pop calc(var(--chart-dur,.7s)*.55) cubic-bezier(.2,1.4,.3,1) both}
.chart-slice{transform-origin:212px 212px;animation:chart-pop calc(var(--chart-dur,.7s)*.7) cubic-bezier(.2,1.2,.3,1) both}
.chart-label{animation:chart-fade calc(var(--chart-dur,.7s)*.75) ease-out both}
@keyframes chart-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes chart-draw{to{stroke-dashoffset:0}}
@keyframes chart-fade{from{opacity:0}to{opacity:1}}
@keyframes chart-pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.chart-bar,.chart-line,.chart-area,.chart-dot,.chart-slice,.chart-label{animation:none;stroke-dashoffset:0}}
`.trim();

export function buildChartSvg(c: Omit<ChartSelection, 'svg' | 'id' | 'kind' | 'title'>): string {
  const { type, heading, data, unit, showValues, showLabels, donut, smooth, animateMs } = c;
  const scale = animateMs / 800; // delays/durations relative to the 800ms default
  const delay = (i: number) => `animation-delay:${Math.round(i * 90 * scale)}ms`;
  const ink = '#111827', muted = '#64748B', grid = '#E2E5EA';
  const font = `font-family="Inter,'Hind Siliguri',system-ui,sans-serif"`;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}" width="${CHART_WIDTH}" height="${CHART_HEIGHT}" style="--chart-dur:${animateMs}ms" ${font}>`,
    `<style>${SVG_STYLE}</style>`,
    `<rect x="1" y="1" width="${CHART_WIDTH - 2}" height="${CHART_HEIGHT - 2}" rx="16" fill="#FFFFFF" stroke="${grid}"/>`,
  ];
  if (heading.trim()) {
    parts.push(`<text x="32" y="42" font-size="24" font-weight="700" fill="${ink}">${esc(heading.trim())}</text>`);
  }

  if (type === 'pie') {
    const { slices, total, cx, cy } = pieSlices(data, donut);
    slices.forEach((s, i) => {
      if (!s.d) return;
      parts.push(`<path class="chart-slice" style="${delay(i)}" d="${s.d}" fill="${data[i].color}" stroke="#FFFFFF" stroke-width="2"/>`);
    });
    if (donut) {
      parts.push(
        `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="30" font-weight="700" fill="${ink}">${esc(fmt(total) + unit)}</text>`,
        `<text x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="13" fill="${muted}">Total</text>`,
      );
    }
    if (showLabels) {
      data.forEach((d, i) => {
        const ly = 118 + i * 34;
        if (ly > CHART_HEIGHT - 24) return;
        const val = showValues ? ` — ${fmt(d.value)}${unit} (${fmt(slices[i].pct)}%)` : '';
        parts.push(
          `<g class="chart-label" style="${delay(i)}">` +
          `<rect x="392" y="${ly - 12}" width="14" height="14" rx="4" fill="${d.color}"/>` +
          `<text x="416" y="${ly}" font-size="15" fill="${ink}">${esc(d.label + val)}</text></g>`,
        );
      });
    }
  } else {
    const plot = makePlot(data, !!heading.trim());
    for (const t of plot.ticks) {
      const ty = plot.y(t);
      parts.push(
        `<line x1="${plot.left}" y1="${ty.toFixed(1)}" x2="${plot.right}" y2="${ty.toFixed(1)}" stroke="${grid}"/>`,
        `<text x="${plot.left - 8}" y="${(ty + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="${muted}">${esc(fmt(t))}</text>`,
      );
    }
    const baseY = plot.y(0);
    parts.push(`<line x1="${plot.left}" y1="${baseY.toFixed(1)}" x2="${plot.right}" y2="${baseY.toFixed(1)}" stroke="#CBD2DC" stroke-width="1.5"/>`);

    if (type === 'bar') {
      data.forEach((d, i) => {
        const { cx, slotW } = plot.slot(i, data.length);
        const w = Math.min(slotW * 0.58, 72);
        const vy = plot.y(d.value);
        const yTop = Math.min(vy, baseY);
        const h = Math.max(Math.abs(baseY - vy), 1);
        const origin = d.value >= 0 ? 'bottom' : 'top';
        parts.push(
          `<rect class="chart-bar" style="transform-origin:center ${origin};${delay(i)}" x="${(cx - w / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${d.color}"/>`,
        );
        if (showValues) {
          const ly = d.value >= 0 ? yTop - 8 : yTop + h + 18;
          parts.push(`<text class="chart-label" style="${delay(i)}" x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="14" font-weight="600" fill="${ink}">${esc(fmt(d.value) + unit)}</text>`);
        }
        if (showLabels) {
          parts.push(`<text x="${cx.toFixed(1)}" y="${plot.bottom + 22}" text-anchor="middle" font-size="13" fill="${muted}">${esc(d.label)}</text>`);
        }
      });
    } else {
      const points = data.map((d, i) => ({ x: plot.slot(i, data.length).cx, y: plot.y(d.value) }));
      const dPath = linePath(points, smooth);
      const stroke = data[0]?.color ?? PALETTE[0];
      if (points.length > 1) {
        const area = `${dPath} L ${points[points.length - 1].x.toFixed(2)} ${baseY.toFixed(1)} L ${points[0].x.toFixed(2)} ${baseY.toFixed(1)} Z`;
        parts.push(`<path class="chart-area" d="${area}" fill="${stroke}" opacity="0.14"/>`);
      }
      parts.push(`<path class="chart-line" pathLength="1" d="${dPath}" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`);
      points.forEach((p, i) => {
        parts.push(`<circle class="chart-dot" style="${delay(i + 2)}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="#FFFFFF" stroke="${data[i].color}" stroke-width="3"/>`);
        if (showValues) {
          parts.push(`<text class="chart-label" style="${delay(i + 2)}" x="${p.x.toFixed(1)}" y="${(p.y - 14).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="600" fill="${ink}">${esc(fmt(data[i].value) + unit)}</text>`);
        }
        if (showLabels) {
          parts.push(`<text x="${p.x.toFixed(1)}" y="${plot.bottom + 22}" text-anchor="middle" font-size="13" fill="${muted}">${esc(data[i].label)}</text>`);
        }
      });
    }
  }
  parts.push('</svg>');
  return parts.join('');
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export default function ChartPanel({
  onAdd,
  defaultType = 'bar',
  initialHeading = 'Subject Marks',
  initialData,
  className = '',
}: ChartPanelProps) {
  const [type, setType] = useState<ChartType>(defaultType);
  const [heading, setHeading] = useState(initialHeading);
  const [unit, setUnit] = useState('');
  const [rows, setRows] = useState<Row[]>(() =>
    (initialData?.length ? initialData : PRESETS[0].data.map(([label, value]) => ({ label, value, color: '' })))
      .map((d, i) => makeRow(d.label, d.value, i, d.color || undefined)),
  );
  const [showValues, setShowValues] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [donut, setDonut] = useState(false);
  const [smooth, setSmooth] = useState(true);
  const [animateMs, setAnimateMs] = useState(800);
  const [duration, setDuration] = useState(5);
  const [bulk, setBulk] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [playKey, setPlayKey] = useState(0);
  const [lastAdded, setLastAdded] = useState('');

  const data: ChartDatum[] = useMemo(
    () =>
      rows
        .map((r) => ({ label: r.label.trim(), value: parseChartValue(r.value), color: r.color }))
        .filter((d) => d.label !== '' && Number.isFinite(d.value)),
    [rows],
  );
  const invalidRows = rows.filter(
    (r) => r.label.trim() !== '' && !Number.isFinite(parseChartValue(r.value)),
  ).length;
  const pieTotal = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const problem =
    data.length === 0
      ? 'Add at least one label with a number.'
      : type === 'pie' && pieTotal <= 0
        ? 'Pie needs at least one value above zero.'
        : invalidRows > 0
          ? `${invalidRows} row${invalidRows > 1 ? 's have' : ' has'} a value that is not a number.`
          : '';

  const selection = (): ChartSelection => {
    const base = {
      type, heading: heading.trim(), data, unit,
      showValues, showLabels, donut, smooth, animateMs, duration,
      width: CHART_WIDTH, height: CHART_HEIGHT,
    };
    const typeName = TYPE_META.find((t) => t.id === type)?.name ?? 'Chart';
    return {
      ...base,
      id: `chart-${type}-${Date.now().toString(36)}`,
      kind: 'chart',
      title: `${typeName} Chart${base.heading ? ` — ${base.heading}` : ''}`,
      svg: buildChartSvg(base),
    };
  };

  const add = () => {
    if (problem) return;
    const chart = selection();
    onAdd(chart.title, chart);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('atlas-chart', { detail: chart }));
    }
    setLastAdded(chart.title);
  };

  const switchType = (t: ChartType) => {
    setType(t);
    setPlayKey((k) => k + 1);
  };

  const loadPreset = (p: (typeof PRESETS)[number]) => {
    setType(p.type);
    setHeading(p.heading);
    setUnit(p.unit);
    setRows(p.data.map(([label, value], i) => makeRow(label, value, i)));
    setPlayKey((k) => k + 1);
  };

  const applyBulk = () => {
    const parsed: Row[] = [];
    const bad: string[] = [];
    bulk.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) return;
      const m = t.match(/^(.+?)[\s:,\t]+(-?[০-৯0-9]*\.?[০-৯0-9]+)\s*%?$/);
      if (!m) { bad.push(t); return; }
      parsed.push(makeRow(m[1].trim(), parseChartValue(m[2]), parsed.length));
    });
    if (parsed.length === 0) {
      setBulkError('Nothing parsed. Use one "Label: value" per line.');
      return;
    }
    setRows(parsed);
    setBulk('');
    setBulkError(bad.length ? `Skipped ${bad.length} line${bad.length > 1 ? 's' : ''} without a number.` : '');
    setPlayKey((k) => k + 1);
  };

  const updateRow = (id: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /* Animated preview: same geometry as buildChartSvg, rendered as React
     SVG so typing updates it in place; entrance animation replays only
     when playKey changes (mount, type switch, preset/bulk, Replay). */
  const preview = useMemo(() => {
    const ink = '#111827', muted = '#64748B', grid = '#E2E5EA';
    const scale = animateMs / 800;
    const delay = (i: number) => ({ animationDelay: `${Math.round(i * 90 * scale)}ms` });
    const body: ReactNode[] = [];
    if (data.length === 0) {
      body.push(
        <text key="empty" x={CHART_WIDTH / 2} y={CHART_HEIGHT / 2} textAnchor="middle" fontSize="16" fill={muted}>
          Add data to see the chart
        </text>,
      );
    } else if (type === 'pie') {
      const { slices, total, cx, cy } = pieSlices(data, donut);
      slices.forEach((s, i) => {
        if (!s.d) return;
        body.push(
          <path key={`s${i}`} className="chart-slice" style={delay(i)} d={s.d}
            fill={data[i].color} stroke="#FFFFFF" strokeWidth={2} />,
        );
      });
      if (donut) {
        body.push(
          <text key="tot" x={cx} y={cy - 2} textAnchor="middle" fontSize="30" fontWeight="700" fill={ink}>{fmt(total) + unit}</text>,
          <text key="totl" x={cx} y={cy + 22} textAnchor="middle" fontSize="13" fill={muted}>Total</text>,
        );
      }
      if (showLabels) {
        data.forEach((d, i) => {
          const ly = 118 + i * 34;
          if (ly > CHART_HEIGHT - 24) return;
          body.push(
            <g key={`l${i}`} className="chart-label" style={delay(i)}>
              <rect x={392} y={ly - 12} width={14} height={14} rx={4} fill={d.color} />
              <text x={416} y={ly} fontSize="15" fill={ink}>
                {d.label + (showValues ? ` — ${fmt(d.value)}${unit} (${fmt(slices[i].pct)}%)` : '')}
              </text>
            </g>,
          );
        });
      }
    } else {
      const plot = makePlot(data, !!heading.trim());
      plot.ticks.forEach((t, i) => {
        const ty = plot.y(t);
        body.push(
          <line key={`g${i}`} x1={plot.left} y1={ty} x2={plot.right} y2={ty} stroke={grid} />,
          <text key={`gt${i}`} x={plot.left - 8} y={ty + 4} textAnchor="end" fontSize="12" fill={muted}>{fmt(t)}</text>,
        );
      });
      const baseY = plot.y(0);
      body.push(<line key="base" x1={plot.left} y1={baseY} x2={plot.right} y2={baseY} stroke="#CBD2DC" strokeWidth={1.5} />);
      if (type === 'bar') {
        data.forEach((d, i) => {
          const { cx, slotW } = plot.slot(i, data.length);
          const w = Math.min(slotW * 0.58, 72);
          const vy = plot.y(d.value);
          const yTop = Math.min(vy, baseY);
          const h = Math.max(Math.abs(baseY - vy), 1);
          body.push(
            <rect key={`b${i}`} className="chart-bar"
              style={{ transformOrigin: `center ${d.value >= 0 ? 'bottom' : 'top'}`, ...delay(i) }}
              x={cx - w / 2} y={yTop} width={w} height={h} rx={6} fill={d.color} />,
          );
          if (showValues) {
            body.push(
              <text key={`v${i}`} className="chart-label" style={delay(i)} x={cx}
                y={d.value >= 0 ? yTop - 8 : yTop + h + 18} textAnchor="middle"
                fontSize="14" fontWeight="600" fill={ink}>{fmt(d.value) + unit}</text>,
            );
          }
          if (showLabels) {
            body.push(
              <text key={`x${i}`} x={cx} y={plot.bottom + 22} textAnchor="middle" fontSize="13" fill={muted}>{d.label}</text>,
            );
          }
        });
      } else {
        const points = data.map((d, i) => ({ x: plot.slot(i, data.length).cx, y: plot.y(d.value) }));
        const dPath = linePath(points, smooth);
        const stroke = data[0]?.color ?? PALETTE[0];
        if (points.length > 1) {
          body.push(
            <path key="area" className="chart-area"
              d={`${dPath} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`}
              fill={stroke} opacity={0.14} />,
          );
        }
        body.push(
          <path key="line" className="chart-line" pathLength={1} d={dPath} fill="none"
            stroke={stroke} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />,
        );
        points.forEach((p, i) => {
          body.push(
            <circle key={`d${i}`} className="chart-dot" style={delay(i + 2)} cx={p.x} cy={p.y} r={5.5}
              fill="#FFFFFF" stroke={data[i].color} strokeWidth={3} />,
          );
          if (showValues) {
            body.push(
              <text key={`v${i}`} className="chart-label" style={delay(i + 2)} x={p.x} y={p.y - 14}
                textAnchor="middle" fontSize="14" fontWeight="600" fill={ink}>{fmt(data[i].value) + unit}</text>,
            );
          }
          if (showLabels) {
            body.push(
              <text key={`x${i}`} x={p.x} y={plot.bottom + 22} textAnchor="middle" fontSize="13" fill={muted}>{data[i].label}</text>,
            );
          }
        });
      }
    }
    return (
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="h-auto w-full" role="img"
        style={{ '--chart-dur': `${animateMs}ms` } as CSSProperties}
        aria-label={`${type} chart${heading.trim() ? `: ${heading.trim()}` : ''}, ${data.length} values`}>
        <style>{SVG_STYLE}</style>
        <rect x={1} y={1} width={CHART_WIDTH - 2} height={CHART_HEIGHT - 2} rx={16} fill="#FFFFFF" stroke={grid} />
        {heading.trim() && (
          <text x={32} y={42} fontSize="24" fontWeight="700" fill={ink}>{heading.trim()}</text>
        )}
        <g key={playKey}>{body}</g>
      </svg>
    );
    // playKey intentionally re-creates the animated group on replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, type, heading, unit, showValues, showLabels, donut, smooth, animateMs, playKey]);

  const toggleCls = (on: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
      on
        ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:bg-[#181A1F] dark:text-gray-400 dark:hover:bg-[#26282E] dark:hover:text-gray-100'
    }`;

  return (
    <section className={`card flex w-full flex-col gap-3 p-4 ${className}`} aria-label="Chart builder">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">Chart</h2>
          <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">চার্ট</span>
        </div>
        <button type="button" onClick={() => setPlayKey((k) => k + 1)} className="btn2 shrink-0">
          Replay animation
        </button>
      </header>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chart type">
        {TYPE_META.map((t) => (
          <button key={t.id} type="button" aria-pressed={type === t.id}
            onClick={() => switchType(t.id)} className={toggleCls(type === t.id)}>
            {t.name} <span className="opacity-60">{t.bn}</span>
          </button>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-gray-200 dark:bg-[#26282E] sm:block" aria-hidden="true" />
        {PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => loadPreset(p)} className={toggleCls(false)}>
            {p.name}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg">{preview}</div>

      <div className="grid grid-cols-[1fr_92px] gap-2">
        <label className="flex flex-col gap-1">
          <span className="label">Heading</span>
          <input className="field" value={heading} onChange={(e) => setHeading(e.target.value)}
            placeholder="Chart heading" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Unit</span>
          <input className="field" value={unit} onChange={(e) => setUnit(e.target.value)}
            placeholder="%, marks" />
        </label>
      </div>

      <div className="flex flex-col gap-1.5" aria-label="Chart data">
        {rows.map((r, i) => {
          const bad = r.label.trim() !== '' && !Number.isFinite(parseChartValue(r.value));
          return (
            <div key={r.id} className="grid grid-cols-[28px_1fr_84px_28px] items-center gap-1.5">
              <input type="color" value={r.color} aria-label={`Colour for row ${i + 1}`}
                onChange={(e) => updateRow(r.id, { color: e.target.value })}
                className="h-8 w-7 cursor-pointer rounded border border-gray-200 bg-transparent p-0.5 dark:border-[#26282E]" />
              <input className="field" value={r.label} placeholder={`Label ${i + 1}`}
                aria-label={`Label ${i + 1}`}
                onChange={(e) => updateRow(r.id, { label: e.target.value })} />
              <input className="field" value={r.value} inputMode="decimal" placeholder="0"
                aria-label={`Value ${i + 1}`} aria-invalid={bad}
                style={bad ? { borderColor: 'var(--danger)' } : undefined}
                onChange={(e) => updateRow(r.id, { value: e.target.value })} />
              <button type="button" aria-label={`Remove row ${i + 1}`}
                disabled={rows.length <= 1}
                onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                className="atlas-ghost atlas-icon text-base leading-none">×</button>
            </div>
          );
        })}
        <button type="button" className="btn2 self-start"
          onClick={() => setRows((prev) => [...prev, makeRow('', '', prev.length)])}>
          + Add row
        </button>
      </div>

      <details className="rounded-lg border border-gray-200 p-2.5 dark:border-[#26282E]">
        <summary className="cursor-pointer text-xs font-semibold text-gray-600 dark:text-gray-300">
          Paste data (one "Label: value" per line)
        </summary>
        <textarea className="field mt-2" rows={4} value={bulk}
          onChange={(e) => setBulk(e.target.value)}
          placeholder={'Biology: ৯২\nChemistry: 85\nPhysics: 78'} aria-label="Paste chart data" />
        {bulkError && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{bulkError}</p>}
        <button type="button" className="btn2 mt-2" onClick={applyBulk} disabled={!bulk.trim()}>
          Use pasted data
        </button>
      </details>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chart options">
        <button type="button" aria-pressed={showValues} className={toggleCls(showValues)}
          onClick={() => setShowValues((v) => !v)}>Values</button>
        <button type="button" aria-pressed={showLabels} className={toggleCls(showLabels)}
          onClick={() => setShowLabels((v) => !v)}>{type === 'pie' ? 'Legend' : 'Labels'}</button>
        {type === 'pie' && (
          <button type="button" aria-pressed={donut} className={toggleCls(donut)}
            onClick={() => { setDonut((v) => !v); setPlayKey((k) => k + 1); }}>Donut</button>
        )}
        {type === 'line' && (
          <button type="button" aria-pressed={smooth} className={toggleCls(smooth)}
            onClick={() => setSmooth((v) => !v)}>Smooth curve</button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="label">Animation {(animateMs / 1000).toFixed(1)}s</span>
          <input type="range" className="atlas-range" min={300} max={2000} step={100}
            value={animateMs} onChange={(e) => setAnimateMs(Number(e.target.value))}
            aria-label="Animation duration" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Clip length {duration}s</span>
          <input type="range" className="atlas-range" min={2} max={15} step={1}
            value={duration} onChange={(e) => setDuration(Number(e.target.value))}
            aria-label="Clip length in seconds" />
        </label>
      </div>

      {problem && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{problem}</p>}

      <div className="flex items-center gap-2">
        <button type="button" className="btn flex-1" onClick={add} disabled={!!problem}>
          Add chart to timeline
        </button>
        {lastAdded && !problem && (
          <span className="truncate text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Added: {lastAdded}
          </span>
        )}
      </div>
    </section>
  );
}
