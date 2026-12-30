import { useEffect, useRef, useState } from 'react';

/** Colour wheel picker: circle-e hue (angle) + saturation (radius),
 *  lightness slider, opacity (alpha) slider, hex input, preset swatches,
 *  native colour input shudhu fallback hishebe vitore.
 *  Output: alpha 100% hole #rrggbb, kom hole #rrggbbaa (CSS-e chole, persist hoy). */

export interface RGBA { r: number; g: number; b: number; a: number }

export function parseColor(value: string): RGBA {
  const v = (value || '').trim();
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  const rgba = v.match(/rgba?\(([^)]+)\)/i);
  if (rgba) {
    const p = rgba[1].split(',').map((s) => parseFloat(s));
    return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0, a: p.length > 3 ? p[3] : 1 };
  }
  return { r: 249, g: 115, b: 22, a: 1 };
}

export function toHex({ r, g, b, a }: RGBA): string {
  const base = '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  return a >= 0.999 ? base : base + Math.round(a * 255).toString(16).padStart(2, '0');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 360;
  if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

const SWATCHES = ['#FFFFFF', '#111827', '#F97316', '#FF8A50', '#FCD46C', '#F5A623', '#C81E1E', '#DB2777', '#793CD5', '#1F5BFF', '#0F766E', '#22C55E', '#00B140', '#FFF7E8', '#FFE873', '#000000'];
const CHECKER = 'repeating-conic-gradient(#9ca3af 0% 25%, #f3f4f6 0% 50%) 0 0/12px 12px';

interface Props {
  value: string;
  onChange: (color: string) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export default function ColorWheel({ value, onChange, label = 'Colour', disabled, className = '', id }: Props) {
  const [open, setOpen] = useState(false);
  const rgba = parseColor(value);
  const [h, s, l] = rgbToHsl(rgba.r, rgba.g, rgba.b);
  const [hexText, setHexText] = useState(toHex(rgba));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const restored = useRef(false);

  // Persist: age choose kora colour label onujayi mone thake
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = localStorage.getItem(`atlas-color:${label}`);
      if (saved && saved !== value) onChange(saved);
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setHexText(toHex(parseColor(value))); }, [value]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  // Wheel draw: angle=hue, radius=saturation, current lightness-e
  useEffect(() => {
    const cv = canvasRef.current;
    if (!open || !cv) return;
    const size = cv.width, ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    const c = size / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x - c, dy = y - c, dist = Math.hypot(dx, dy);
      const i = (y * size + x) * 4;
      if (dist > c) { img.data[i + 3] = 0; continue; }
      const hue = (Math.atan2(dy, dx) * 180) / Math.PI;
      const [r, g, b] = hslToRgb(hue, dist / c, Math.max(0.08, Math.min(0.92, l || 0.5)));
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [open, l]);

  const emit = (next: RGBA) => {
    const hex = toHex(next);
    try { localStorage.setItem(`atlas-color:${label}`, hex); } catch { /* ignore */ }
    onChange(hex);
  };
  const emitHsl = (nh: number, ns: number, nl: number, na = rgba.a) => {
    const [r, g, b] = hslToRgb(nh, ns, nl);
    emit({ r, g, b, a: na });
  };

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;
    const sat = Math.min(1, Math.hypot(dx, dy) / (rect.width / 2));
    const hue = (Math.atan2(dy, dx) * 180) / Math.PI;
    emitHsl(hue, sat, Math.max(0.08, Math.min(0.92, l || 0.5)));
  };

  const markerX = 50 + Math.cos((h * Math.PI) / 180) * s * 50;
  const markerY = 50 + Math.sin((h * Math.PI) / 180) * s * 50;
  const solid = toHex({ ...rgba, a: 1 });

  return (
    <span ref={wrapRef} className={`relative inline-flex shrink-0 ${className}`}>
      <button
        id={id} type="button" disabled={disabled} aria-label={`${label} colour wheel`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="h-9 w-9 rounded-full border-2 border-white shadow ring-1 ring-black/25 disabled:opacity-40"
        style={{ background: `linear-gradient(${toHex(rgba)}, ${toHex(rgba)}), ${CHECKER}` }}
      />
      {open && !disabled && (
        <span className="absolute left-0 top-11 z-[80] block w-[216px] rounded-2xl bg-[#181A1F] p-3 shadow-2xl ring-1 ring-white/15">
          <span className="relative mx-auto block h-[168px] w-[168px]">
            <canvas
              ref={canvasRef} width={168} height={168} aria-label={`${label} colour circle`}
              className="h-[168px] w-[168px] cursor-crosshair touch-none rounded-full"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
              onPointerMove={(e) => { if (e.buttons) pick(e); }}
            />
            <span className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-black/40"
              style={{ left: `${markerX}%`, top: `${markerY}%`, background: solid }} />
          </span>
          <label className="mt-3 block text-[11px] font-bold text-gray-300">
            আলো / Lightness {Math.round(l * 100)}%
            <input type="range" min={5} max={95} value={Math.round(l * 100)} aria-label="Lightness"
              onChange={(e) => emitHsl(h, s, Number(e.target.value) / 100)}
              className="w-full accent-[#FF8A50]" />
          </label>
          <label className="mt-1 block text-[11px] font-bold text-gray-300">
            Opacity {Math.round(rgba.a * 100)}%
            <span className="block rounded" style={{ background: `linear-gradient(90deg, transparent, ${solid}), ${CHECKER}` }}>
              <input type="range" min={0} max={100} value={Math.round(rgba.a * 100)} aria-label="Opacity"
                onChange={(e) => emit({ ...rgba, a: Number(e.target.value) / 100 })}
                className="w-full accent-[#FF8A50]" />
            </span>
          </label>
          <span className="mt-2 flex items-center gap-2">
            <span className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-white/25" style={{ background: `linear-gradient(${toHex(rgba)}, ${toHex(rgba)}), ${CHECKER}` }} />
            <input value={hexText} aria-label="Hex colour" spellCheck={false}
              onChange={(e) => {
                setHexText(e.target.value);
                if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(e.target.value.trim())) emit(parseColor(e.target.value.trim()));
              }}
              className="min-w-0 flex-1 rounded-lg bg-white px-2 py-1.5 font-mono text-xs font-bold uppercase text-gray-900" />
            <input type="color" value={solid} aria-label="Native colour fallback"
              onChange={(e) => emit({ ...parseColor(e.target.value), a: rgba.a })}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-lg border border-white/20 bg-transparent p-0.5" />
          </span>
          <span className="mt-2 flex flex-wrap gap-1.5">
            {SWATCHES.map((c) => (
              <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => emit({ ...parseColor(c), a: rgba.a })}
                className="h-6 w-6 rounded-full ring-1 ring-white/30" style={{ background: c }} />
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
