import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * LumetriScopes — Premiere-style colour scopes with real pixel analysis.
 * Source: an uploaded image, or a procedurally generated test gradient.
 * Scopes: waveform (luma / RGB parade), vectorscope, RGB + luma histogram.
 * Every scope is plotted from the actual ImageData of the source frame.
 */

type GradientKind = 'sunset' | 'spectrum' | 'chart' | 'teal-orange';
type WaveMode = 'luma' | 'parade';

interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  name: string;
}

const GRADIENTS: { id: GradientKind; label: string; hint: string }[] = [
  { id: 'sunset', label: 'Sunset Scene', hint: 'Sky, sun and silhouettes' },
  { id: 'spectrum', label: 'Hue Spectrum', hint: 'Full hue x luminance sweep' },
  { id: 'chart', label: 'Colour Chart', hint: 'Checker patches + grey ramp' },
  { id: 'teal-orange', label: 'Teal / Orange', hint: 'Complementary grade test' },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ------------------------------------------------------------------ */
/* Generated test sources                                              */
/* ------------------------------------------------------------------ */

function makeGradient(kind: GradientKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const x = c.getContext('2d')!;

  if (kind === 'sunset') {
    const sky = x.createLinearGradient(0, 0, 0, 360);
    sky.addColorStop(0, '#1b2a6b');
    sky.addColorStop(0.35, '#7a3b8f');
    sky.addColorStop(0.62, '#e85d3d');
    sky.addColorStop(0.82, '#ffb347');
    sky.addColorStop(1, '#ffe9a8');
    x.fillStyle = sky;
    x.fillRect(0, 0, 640, 360);
    const sun = x.createRadialGradient(320, 238, 8, 320, 238, 130);
    sun.addColorStop(0, 'rgba(255,252,230,1)');
    sun.addColorStop(0.28, 'rgba(255,214,120,0.95)');
    sun.addColorStop(1, 'rgba(255,150,60,0)');
    x.fillStyle = sun;
    x.fillRect(120, 40, 400, 330);
    x.fillStyle = '#fff7dd';
    x.beginPath();
    x.arc(320, 238, 42, 0, Math.PI * 2);
    x.fill();
    const ridge = (base: number, amp: number, colour: string, seed: number) => {
      x.fillStyle = colour;
      x.beginPath();
      x.moveTo(0, 360);
      for (let px = 0; px <= 640; px += 16) {
        const y = base - Math.abs(Math.sin(px * 0.011 + seed)) * amp - Math.sin(px * 0.037 + seed * 2) * amp * 0.25;
        x.lineTo(px, y);
      }
      x.lineTo(640, 360);
      x.closePath();
      x.fill();
    };
    ridge(292, 58, '#4a2a5e', 1.7);
    ridge(326, 44, '#241733', 4.2);
    ridge(352, 26, '#0d0a18', 8.9);
  } else if (kind === 'spectrum') {
    const cols = 160;
    const rows = 90;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const hue = (i / cols) * 360;
        const light = 4 + (j / rows) * 92;
        const sat = 92 - Math.abs(j / rows - 0.5) * 55;
        x.fillStyle = `hsl(${hue},${sat}%,${light}%)`;
        x.fillRect((i * 640) / cols, (j * 360) / rows, 640 / cols + 1, 360 / rows + 1);
      }
    }
  } else if (kind === 'chart') {
    const patches = [
      '#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa',
      '#d67e2c', '#505fa6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e',
      '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1',
      '#f2f3f2', '#c8c8c8', '#a0a0a0', '#7a7a79', '#555555', '#343434',
    ];
    x.fillStyle = '#111114';
    x.fillRect(0, 0, 640, 360);
    patches.forEach((p, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      x.fillStyle = p;
      x.fillRect(28 + col * 100, 24 + row * 80, 88, 68);
    });
  } else {
    const bg = x.createLinearGradient(0, 0, 640, 360);
    bg.addColorStop(0, '#042f36');
    bg.addColorStop(0.55, '#0b5e63');
    bg.addColorStop(1, '#0e2a3a');
    x.fillStyle = bg;
    x.fillRect(0, 0, 640, 360);
    const glow = x.createRadialGradient(430, 130, 10, 430, 130, 300);
    glow.addColorStop(0, 'rgba(255,150,70,0.85)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, 640, 360);
    // Skin-tone subject shapes against the teal field.
    const skin = x.createRadialGradient(300, 150, 20, 320, 185, 165);
    skin.addColorStop(0, '#f2c49b');
    skin.addColorStop(0.6, '#d99a68');
    skin.addColorStop(1, '#8a542f');
    x.fillStyle = skin;
    x.beginPath();
    x.ellipse(320, 185, 105, 138, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(30,16,10,0.9)';
    x.beginPath();
    x.ellipse(320, 62, 112, 52, 0, Math.PI, Math.PI * 2);
    x.fill();
    x.fillStyle = '#e8e2d6';
    x.fillRect(0, 322, 640, 38);
    x.fillStyle = '#14161a';
    x.fillRect(0, 0, 640, 26);
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Scope renderers — all read the same real pixel buffer               */
/* ------------------------------------------------------------------ */

function scopeBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#0a0b0d';
  ctx.fillRect(0, 0, w, h);
}

function drawWaveform(canvas: HTMLCanvasElement, p: Pixels, mode: WaveMode, gain: number) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const padL = 34;
  const padR = 8;
  const plotW = W - padL - padR;
  const plotH = H - 18;
  const top = 6;
  // Density buffers: luma uses [0]; parade uses one per channel.
  const buffers = [new Float32Array(plotW * plotH), new Float32Array(plotW * plotH), new Float32Array(plotW * plotH)];
  const sectionW = mode === 'parade' ? plotW / 3 : plotW;

  for (let sy = 0; sy < p.height; sy++) {
    for (let sx = 0; sx < p.width; sx++) {
      const i = (sy * p.width + sx) * 4;
      const r = p.data[i];
      const g = p.data[i + 1];
      const b = p.data[i + 2];
      if (mode === 'luma') {
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const px = Math.min(plotW - 1, Math.floor((sx / p.width) * plotW));
        const py = Math.min(plotH - 1, Math.floor((1 - y / 255) * plotH));
        buffers[0][py * plotW + px] += 1;
      } else {
        const vals = [r, g, b];
        for (let ch = 0; ch < 3; ch++) {
          const px = Math.min(
            plotW - 1,
            Math.floor(ch * sectionW + (sx / p.width) * (sectionW - 4)),
          );
          const py = Math.min(plotH - 1, Math.floor((1 - vals[ch] / 255) * plotH));
          buffers[ch][py * plotW + px] += 1;
        }
      }
    }
  }

  scopeBackground(ctx, W, H);
  const img = ctx.createImageData(plotW, plotH);
  const tints: [number, number, number][] =
    mode === 'luma'
      ? [[140, 255, 170], [0, 0, 0], [0, 0, 0]]
      : [[255, 90, 90], [90, 255, 120], [100, 150, 255]];
  for (let idx = 0; idx < plotW * plotH; idx++) {
    const o = idx * 4;
    let r = 10;
    let g = 11;
    let b = 13;
    for (let ch = 0; ch < 3; ch++) {
      const d = buffers[ch][idx];
      if (d <= 0) continue;
      const a = clamp01(1 - Math.exp(-d * 0.16 * gain));
      r += tints[ch][0] * a;
      g += tints[ch][1] * a;
      b += tints[ch][2] * a;
    }
    img.data[o] = Math.min(255, r);
    img.data[o + 1] = Math.min(255, g);
    img.data[o + 2] = Math.min(255, b);
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, padL, top);

  // Graticule: IRE lines.
  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  for (const ire of [0, 25, 50, 75, 100]) {
    const y = top + (1 - ire / 100) * (plotH - 1);
    ctx.strokeStyle = ire === 0 || ire === 100 ? 'rgba(255,138,80,0.45)' : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(212,212,216,0.75)';
    ctx.fillText(String(ire), padL - 5, y + 3);
  }
  if (mode === 'parade') {
    ctx.textAlign = 'center';
    const labels = ['R', 'G', 'B'];
    const colours = ['#ff7a7a', '#7aff9a', '#8ab4ff'];
    labels.forEach((label, ch) => {
      ctx.fillStyle = colours[ch];
      ctx.fillText(label, padL + ch * sectionW + sectionW / 2, H - 3);
      if (ch > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(padL + ch * sectionW - 2, top);
        ctx.lineTo(padL + ch * sectionW - 2, top + plotH);
        ctx.stroke();
      }
    });
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(161,161,170,0.9)';
    ctx.fillText('IRE', padL, H - 3);
  }
}

function cbCr(r: number, g: number, b: number): [number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return [0.564 * (b - y), 0.713 * (r - y)]; // each roughly -128..128
}

function drawVectorscope(canvas: HTMLCanvasElement, p: Pixels, gain: number) {
  const S = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const centre = S / 2;
  const radius = S / 2 - 14;
  const density = new Float32Array(S * S);
  const sumR = new Float32Array(S * S);
  const sumG = new Float32Array(S * S);
  const sumB = new Float32Array(S * S);

  for (let i = 0; i < p.data.length; i += 4) {
    const r = p.data[i];
    const g = p.data[i + 1];
    const b = p.data[i + 2];
    const [cb, cr] = cbCr(r, g, b);
    const px = Math.round(centre + (cb / 128) * radius);
    const py = Math.round(centre - (cr / 128) * radius);
    if (px < 0 || px >= S || py < 0 || py >= S) continue;
    const idx = py * S + px;
    density[idx] += 1;
    sumR[idx] += r;
    sumG[idx] += g;
    sumB[idx] += b;
  }

  scopeBackground(ctx, S, S);
  const img = ctx.createImageData(S, S);
  for (let idx = 0; idx < S * S; idx++) {
    const o = idx * 4;
    const d = density[idx];
    if (d <= 0) {
      img.data[o] = 10;
      img.data[o + 1] = 11;
      img.data[o + 2] = 13;
      img.data[o + 3] = 255;
      continue;
    }
    const a = clamp01(1 - Math.exp(-d * 0.05 * gain));
    // Colour each trace point by the average colour of the pixels landing there.
    const boost = 0.35 + a * 1.15;
    img.data[o] = Math.min(255, 10 + (sumR[idx] / d) * boost * a + 40 * a);
    img.data[o + 1] = Math.min(255, 11 + (sumG[idx] / d) * boost * a + 40 * a);
    img.data[o + 2] = Math.min(255, 13 + (sumB[idx] / d) * boost * a + 40 * a);
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Graticule rings + crosshair.
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (const frac of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    ctx.arc(centre, centre, radius * frac, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(centre - radius, centre);
  ctx.lineTo(centre + radius, centre);
  ctx.moveTo(centre, centre - radius);
  ctx.lineTo(centre, centre + radius);
  ctx.stroke();

  // Skin-tone line: direction of a typical skin colour in Cb/Cr space.
  const [skinCb, skinCr] = cbCr(215, 150, 110);
  const skinLen = Math.hypot(skinCb, skinCr);
  ctx.strokeStyle = 'rgba(255,190,130,0.55)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(centre, centre);
  ctx.lineTo(
    centre + (skinCb / skinLen) * radius,
    centre - (skinCr / skinLen) * radius,
  );
  ctx.stroke();
  ctx.setLineDash([]);

  // 75% colour targets, positioned with the same transform as the trace.
  const targets: { label: string; rgb: [number, number, number] }[] = [
    { label: 'R', rgb: [191, 0, 0] },
    { label: 'Mg', rgb: [191, 0, 191] },
    { label: 'B', rgb: [0, 0, 191] },
    { label: 'Cy', rgb: [0, 191, 191] },
    { label: 'G', rgb: [0, 191, 0] },
    { label: 'Yl', rgb: [191, 191, 0] },
  ];
  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const t of targets) {
    const [cb, cr] = cbCr(t.rgb[0], t.rgb[1], t.rgb[2]);
    const tx = centre + (cb / 128) * radius;
    const ty = centre - (cr / 128) * radius;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.strokeRect(tx - 6, ty - 6, 12, 12);
    ctx.fillStyle = 'rgba(228,228,231,0.9)';
    const lx = centre + (tx - centre) * 1.14;
    const ly = centre + (ty - centre) * 1.14;
    ctx.fillText(t.label, Math.max(10, Math.min(S - 10, lx)), Math.max(11, Math.min(S - 4, ly + 3)));
  }
}

function drawHistogram(canvas: HTMLCanvasElement, p: Pixels, logScale: boolean) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const padL = 8;
  const padR = 8;
  const top = 8;
  const plotW = W - padL - padR;
  const plotH = H - top - 20;
  const bins = [new Float64Array(256), new Float64Array(256), new Float64Array(256), new Float64Array(256)];

  for (let i = 0; i < p.data.length; i += 4) {
    const r = p.data[i];
    const g = p.data[i + 1];
    const b = p.data[i + 2];
    bins[0][r] += 1;
    bins[1][g] += 1;
    bins[2][b] += 1;
    bins[3][Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)] += 1;
  }
  // Light 3-bin smoothing so the trace reads like a scope, not a comb.
  const smooth = bins.map((bin) => {
    const out = new Float64Array(256);
    for (let i = 0; i < 256; i++) {
      out[i] = (bin[Math.max(0, i - 1)] + bin[i] * 2 + bin[Math.min(255, i + 1)]) / 4;
    }
    return out;
  });
  const scale = (v: number) => (logScale ? Math.log1p(v) : v);
  let max = 1;
  for (const bin of smooth) for (let i = 1; i < 255; i++) max = Math.max(max, scale(bin[i]));

  scopeBackground(ctx, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const v of [0, 64, 128, 192, 255]) {
    const gx = padL + (v / 255) * plotW;
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + plotH);
    ctx.stroke();
    ctx.fillStyle = 'rgba(161,161,170,0.9)';
    ctx.fillText(String(v), gx, H - 5);
  }

  const fills = ['rgba(255,70,70,0.55)', 'rgba(70,255,110,0.45)', 'rgba(80,140,255,0.55)', 'rgba(255,255,255,0.20)'];
  ctx.globalCompositeOperation = 'lighter';
  smooth.forEach((bin, ch) => {
    ctx.fillStyle = fills[ch];
    ctx.beginPath();
    ctx.moveTo(padL, top + plotH);
    for (let i = 0; i < 256; i++) {
      const px = padL + (i / 255) * plotW;
      const py = top + plotH - clamp01(scale(bin[i]) / max) * plotH;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(padL + plotW, top + plotH);
    ctx.closePath();
    ctx.fill();
  });
  ctx.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function LumetriScopes() {
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [gradient, setGradient] = useState<GradientKind>('sunset');
  const [waveMode, setWaveMode] = useState<WaveMode>('luma');
  const [gain, setGain] = useState(1.4);
  const [logHist, setLogHist] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const waveRef = useRef<HTMLCanvasElement>(null);
  const vectorRef = useRef<HTMLCanvasElement>(null);
  const histRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadCanvas = useCallback((source: HTMLCanvasElement, name: string) => {
    const maxW = 640;
    const maxH = 640;
    const ratio = Math.min(1, maxW / source.width, maxH / source.height);
    const w = Math.max(2, Math.round(source.width * ratio));
    const h = Math.max(2, Math.round(source.height * ratio));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    setPixels({ data: imageData.data, width: w, height: h, name });
    setPreview(c.toDataURL('image/png'));
    setError('');
  }, []);

  const loadGradient = useCallback(
    (kind: GradientKind) => {
      setGradient(kind);
      loadCanvas(makeGradient(kind), GRADIENTS.find((g) => g.id === kind)?.label ?? kind);
    },
    [loadCanvas],
  );

  useEffect(() => {
    loadGradient('sunset');
    // Initial source only; later changes go through the buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setError('That file is not an image. Choose a PNG, JPG or WebP frame.');
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')!.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        loadCanvas(c, file.name);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setError('Could not read that image file.');
      };
      img.src = url;
    },
    [loadCanvas],
  );

  useEffect(() => {
    if (!pixels) return;
    if (waveRef.current) drawWaveform(waveRef.current, pixels, waveMode, gain);
    if (vectorRef.current) drawVectorscope(vectorRef.current, pixels, gain);
    if (histRef.current) drawHistogram(histRef.current, pixels, logHist);
  }, [pixels, waveMode, gain, logHist]);

  const stats = useMemo(() => {
    if (!pixels) return null;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sy = 0;
    let ssat = 0;
    let shadowClip = 0;
    let highlightClip = 0;
    let minY = 255;
    let maxY = 0;
    const count = pixels.width * pixels.height;
    for (let i = 0; i < pixels.data.length; i += 4) {
      const r = pixels.data[i];
      const g = pixels.data[i + 1];
      const b = pixels.data[i + 2];
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sr += r;
      sg += g;
      sb += b;
      sy += y;
      ssat += Math.max(r, g, b) - Math.min(r, g, b);
      if (y <= 2) shadowClip += 1;
      if (y >= 253) highlightClip += 1;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const meanY = sy / count;
    const shadowPct = (shadowClip / count) * 100;
    const highlightPct = (highlightClip / count) * 100;
    const verdict =
      highlightPct > 2
        ? 'Highlights are clipping — pull exposure or whites down.'
        : shadowPct > 8
          ? 'Shadows are crushing — lift blacks or add fill.'
          : meanY < 70
            ? 'Frame reads underexposed; midtones sit low on the waveform.'
            : meanY > 185
              ? 'Frame reads overexposed; midtones sit high on the waveform.'
              : 'Exposure looks balanced across shadows, midtones and highlights.';
    return {
      meanR: sr / count,
      meanG: sg / count,
      meanB: sb / count,
      meanY,
      saturation: (ssat / count / 255) * 100,
      shadowPct,
      highlightPct,
      minY,
      maxY,
      count,
      verdict,
    };
  }, [pixels]);

  const panel = 'rounded-md border border-zinc-800 bg-zinc-900/70';
  const scopeTitle = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400';
  const segBtn = (active: boolean) =>
    `px-2.5 py-1 text-xs rounded transition-colors ${
      active ? 'bg-[#FF8A50] text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
    }`;

  return (
    <section className="w-full bg-[#101114] p-4 text-zinc-100 sm:p-5">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Lumetri Scopes</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Waveform, vectorscope and histogram plotted from real frame pixels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Waveform</span>
            <div className="flex rounded bg-zinc-800/80 p-0.5">
              <button type="button" className={segBtn(waveMode === 'luma')} onClick={() => setWaveMode('luma')}>
                Luma
              </button>
              <button type="button" className={segBtn(waveMode === 'parade')} onClick={() => setWaveMode('parade')}>
                RGB Parade
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Histogram</span>
            <div className="flex rounded bg-zinc-800/80 p-0.5">
              <button type="button" className={segBtn(logHist)} onClick={() => setLogHist(true)}>
                Log
              </button>
              <button type="button" className={segBtn(!logHist)} onClick={() => setLogHist(false)}>
                Linear
              </button>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            Trace gain
            <input
              type="range"
              min={0.4}
              max={3.2}
              step={0.1}
              value={gain}
              onChange={(e) => setGain(Number(e.target.value))}
              className="w-24 accent-[#FF8A50]"
              aria-label="Scope trace gain"
            />
            <span className="w-8 font-mono text-xs normal-case tracking-normal text-zinc-300">
              {gain.toFixed(1)}x
            </span>
          </label>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        {/* Source column */}
        <div className="flex flex-col gap-4">
          <div
            className={`${panel} p-3 ${dragging ? 'border-[#FF8A50] bg-zinc-900' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className={scopeTitle}>Source Frame</span>
              <span className="max-w-[150px] truncate text-[11px] text-zinc-500" title={pixels?.name}>
                {pixels ? `${pixels.name} · ${pixels.width}x${pixels.height}` : 'Loading'}
              </span>
            </div>
            {preview ? (
              <img loading="lazy" decoding="async"
                src={preview}
                alt="Frame being analysed by the scopes"
                className="aspect-video w-full rounded border border-zinc-800 bg-zinc-950 object-contain"
              />
            ) : (
              <div className="aspect-video w-full rounded border border-zinc-800 bg-zinc-950" />
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-3 w-full rounded bg-[#FF8A50] px-3 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#ffa06e]"
            >
              Upload Image
            </button>
            <p className="mt-2 text-center text-[11px] text-zinc-500">or drop an image anywhere on this panel</p>
            {error && <p className="mt-2 rounded bg-red-950/60 px-2 py-1.5 text-xs text-red-300">{error}</p>}
            <div className="mt-3 border-t border-zinc-800 pt-3">
              <p className="mb-2 text-[11px] uppercase tracking-wider text-zinc-500">Generated gradient</p>
              <div className="grid grid-cols-2 gap-2">
                {GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => loadGradient(g.id)}
                    className={`rounded border px-2 py-2 text-left transition-colors ${
                      gradient === g.id && pixels?.name === g.label
                        ? 'border-[#FF8A50] bg-zinc-800 text-zinc-50'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <span className="block text-xs font-medium">{g.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-tight text-zinc-500">{g.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {stats && (
            <div className={`${panel} p-3`}>
              <span className={scopeTitle}>Frame Analysis</span>
              <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div>
                  <dt className="text-zinc-500">Mean luma</dt>
                  <dd className="font-mono text-sm text-zinc-100">
                    {stats.meanY.toFixed(1)} <span className="text-zinc-500">/ 255</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Luma range</dt>
                  <dd className="font-mono text-sm text-zinc-100">
                    {Math.round(stats.minY)}–{Math.round(stats.maxY)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Mean RGB</dt>
                  <dd className="font-mono text-sm">
                    <span className="text-red-400">{Math.round(stats.meanR)}</span>{' '}
                    <span className="text-green-400">{Math.round(stats.meanG)}</span>{' '}
                    <span className="text-blue-400">{Math.round(stats.meanB)}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Avg saturation</dt>
                  <dd className="font-mono text-sm text-zinc-100">{stats.saturation.toFixed(1)}%</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Shadow clip</dt>
                  <dd className={`font-mono text-sm ${stats.shadowPct > 8 ? 'text-[#FF8A50]' : 'text-zinc-100'}`}>
                    {stats.shadowPct.toFixed(2)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Highlight clip</dt>
                  <dd className={`font-mono text-sm ${stats.highlightPct > 2 ? 'text-[#FF8A50]' : 'text-zinc-100'}`}>
                    {stats.highlightPct.toFixed(2)}%
                  </dd>
                </div>
              </dl>
              <p className="mt-3 border-t border-zinc-800 pt-2.5 text-xs leading-relaxed text-zinc-400">
                {stats.verdict}
              </p>
              <p className="mt-1.5 text-[11px] text-zinc-600">
                {stats.count.toLocaleString()} pixels sampled per scope.
              </p>
            </div>
          )}
        </div>

        {/* Scopes column */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className={`${panel} p-3`}>
            <div className="mb-2 flex items-center justify-between">
              <span className={scopeTitle}>Waveform {waveMode === 'parade' ? '· RGB Parade' : '· Luma'}</span>
              <span className="text-[11px] text-zinc-500">left-to-right matches frame columns</span>
            </div>
            <canvas
              ref={waveRef}
              width={720}
              height={264}
              className="h-auto w-full rounded border border-zinc-800"
              aria-label="Waveform scope"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(0,360px)_1fr]">
            <div className={`${panel} p-3`}>
              <div className="mb-2 flex items-center justify-between">
                <span className={scopeTitle}>Vectorscope</span>
                <span className="text-[11px] text-zinc-500">dashed: skin-tone line</span>
              </div>
              <canvas
                ref={vectorRef}
                width={340}
                height={340}
                className="mx-auto h-auto w-full max-w-[340px] rounded border border-zinc-800"
                aria-label="Vectorscope"
              />
            </div>
            <div className={`${panel} flex flex-col p-3`}>
              <div className="mb-2 flex items-center justify-between">
                <span className={scopeTitle}>Histogram · RGB + Luma</span>
                <span className="flex gap-2.5 text-[11px]">
                  <span className="text-red-400">R</span>
                  <span className="text-green-400">G</span>
                  <span className="text-blue-400">B</span>
                  <span className="text-zinc-300">Luma</span>
                </span>
              </div>
              <canvas
                ref={histRef}
                width={560}
                height={340}
                className="h-auto w-full flex-1 rounded border border-zinc-800"
                aria-label="RGB histogram"
              />
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                {logHist
                  ? 'Log scale reveals shadow and highlight detail that a linear histogram hides.'
                  : 'Linear scale shows true pixel counts; tall spikes dominate the trace.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
