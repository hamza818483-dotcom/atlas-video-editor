import { useCallback, useEffect, useRef, useState } from 'react';

type Props = { onAdd?: (t: string) => void };

const MAX_W = 1280;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / Math.max(0.0001, b - a));
  return t * t * (3 - 2 * t);
};

export default function Keylight({ onAdd }: Props) {
  const outRef = useRef<HTMLCanvasElement>(null);
  const srcRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const rafRef = useRef(0);

  const [keyColor, setKeyColor] = useState('#00b140');
  const [tolerance, setTolerance] = useState(32); // 0-100
  const [spill, setSpill] = useState(55); // 0-100
  const [feather, setFeather] = useState(18); // 0-100
  const [fileName, setFileName] = useState('Demo plate');
  const [size, setSize] = useState('');
  const [transparentPct, setTransparentPct] = useState(0);
  const [pickMode, setPickMode] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [ready, setReady] = useState(0); // bump when source changes

  const process = useCallback(() => {
    const src = srcRef.current;
    const out = outRef.current;
    if (!src || !out || !src.width) return;
    const sctx = src.getContext('2d', { willReadFrequently: true });
    const octx = out.getContext('2d');
    if (!sctx || !octx) return;
    if (out.width !== src.width) out.width = src.width;
    if (out.height !== src.height) out.height = src.height;

    if (showOriginal) {
      octx.clearRect(0, 0, out.width, out.height);
      octx.drawImage(src, 0, 0);
      return;
    }

    const img = sctx.getImageData(0, 0, src.width, src.height);
    const d = img.data;
    const [kr, kg, kb] = hexToRgb(keyColor);
    // Dominant channel of the key colour drives spill suppression.
    const dom = kg >= kr && kg >= kb ? 1 : kr >= kb ? 0 : 2;
    const tol = tolerance / 100; // normalised distance threshold
    const soft = 0.02 + (feather / 100) * 0.35;
    const spillAmt = spill / 100;
    const maxDist = Math.sqrt(3 * 255 * 255);
    let cleared = 0;
    const total = src.width * src.height;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const dr = r - kr, dg = g - kg, db = b - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / maxDist;
      // alpha 0 inside tolerance, ramps to 1 across the feather band
      const alpha = smooth(tol, tol + soft, dist);
      if (alpha <= 0.001) {
        d[i + 3] = 0;
        cleared++;
        continue;
      }
      // Spill: pull the key-dominant channel down toward the stronger
      // of the other two, strongest near the key edge.
      if (spillAmt > 0) {
        const chans = [r, g, b];
        const others = chans.filter((_, idx) => idx !== dom);
        const limit = Math.max(others[0], others[1]);
        if (chans[dom] > limit) {
          const edge = 1 - smooth(tol, tol + soft + 0.25, dist);
          chans[dom] = chans[dom] - (chans[dom] - limit) * spillAmt * Math.max(edge, 0.35);
          d[i] = chans[0]; d[i + 1] = chans[1]; d[i + 2] = chans[2];
        }
      }
      d[i + 3] = Math.round(d[i + 3] * alpha);
      if (alpha < 0.5) cleared++;
    }
    octx.clearRect(0, 0, out.width, out.height);
    octx.putImageData(img, 0, 0);
    setTransparentPct(Math.round((cleared / total) * 100));
  }, [keyColor, tolerance, spill, feather, showOriginal]);

  const schedule = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(process);
  }, [process]);

  useEffect(() => { schedule(); }, [schedule, ready]);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const setSource = useCallback((canvas: HTMLCanvasElement, name: string) => {
    srcRef.current = canvas;
    setFileName(name);
    setSize(`${canvas.width} x ${canvas.height}`);
    setReady((v) => v + 1);
  }, []);

  // Built-in demo plate so keying is visible before any upload.
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 960; c.height = 540;
    const x = c.getContext('2d');
    if (!x) return;
    const grad = x.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#00c853'); grad.addColorStop(1, '#009624');
    x.fillStyle = grad; x.fillRect(0, 0, 960, 540);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 8; i++) x.fillRect(i * 140, 470, 70, 70);
    // Subject: head, torso, book — deliberately non-green.
    x.fillStyle = '#e8b08a'; x.beginPath(); x.arc(480, 190, 72, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#263238'; x.beginPath(); x.arc(480, 158, 74, Math.PI, Math.PI * 2); x.fill();
    x.fillStyle = '#1e3a5f';
    x.beginPath(); x.moveTo(350, 540); x.quadraticCurveTo(360, 330, 480, 310);
    x.quadraticCurveTo(600, 330, 610, 540); x.closePath(); x.fill();
    x.fillStyle = '#f5f0e6'; x.fillRect(400, 400, 160, 110);
    x.fillStyle = '#c62828'; x.fillRect(400, 400, 160, 22);
    x.fillStyle = '#37474f'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center';
    x.fillText('ATLAS', 480, 472);
    setSource(c, 'Demo plate');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_W / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      setShowOriginal(false);
      setSource(c, file.name);
    };
    img.src = url;
  }, [setSource]);

  const pickFromCanvas = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!pickMode && !e.altKey) return;
    const src = srcRef.current;
    const out = outRef.current;
    if (!src || !out) return;
    const rect = out.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * src.width);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * src.height);
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (!ctx || px < 0 || py < 0 || px >= src.width || py >= src.height) return;
    const [r, g, b] = ctx.getImageData(px, py, 1, 1).data;
    setKeyColor(rgbToHex(r, g, b));
    setPickMode(false);
    setShowOriginal(false);
  };

  const download = () => {
    const out = outRef.current;
    if (!out) return;
    const wasOriginal = showOriginal;
    if (wasOriginal) { setShowOriginal(false); }
    // Re-run keying synchronously so the export is never the original.
    requestAnimationFrame(() => {
      process();
      out.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName.replace(/\.[^.]+$/, '') + '-keyed.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, 'image/png');
    });
  };

  const slider = (
    label: string, value: number, set: (v: number) => void, hint: string,
  ) => (
    <label className="block">
      <span className="flex items-center justify-between text-xs text-zinc-300">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-zinc-500">{value}</span>
      </span>
      <input
        type="range" min={0} max={100} value={value}
        onChange={(e) => set(Number(e.target.value))}
        className="mt-1.5 w-full accent-emerald-500"
      />
      <span className="text-[11px] leading-tight text-zinc-500">{hint}</span>
    </label>
  );

  return (
    <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-wide">Keylight</h3>
          <p className="text-[11px] text-zinc-500">Chroma key — real per-pixel alpha over checkerboard</p>
        </div>
        <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] tabular-nums text-zinc-400">
          {transparentPct}% transparent
        </span>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) loadFile(f); }}
        className={`relative overflow-hidden rounded-lg border ${dragOver ? 'border-emerald-500' : 'border-zinc-800'}`}
        style={{
          backgroundColor: '#27272a',
          backgroundImage:
            'linear-gradient(45deg,#3f3f46 25%,transparent 25%),linear-gradient(-45deg,#3f3f46 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#3f3f46 75%),linear-gradient(-45deg,transparent 75%,#3f3f46 75%)',
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
        }}
      >
        <canvas
          ref={outRef}
          onClick={pickFromCanvas}
          className={`block h-auto w-full ${pickMode ? 'cursor-crosshair' : ''}`}
          title={pickMode ? 'Click the background colour to key it out' : 'Alt-click to sample the key colour'}
        />
        {pickMode && (
          <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-[11px] text-emerald-300">
            Click the background to sample its colour
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-md bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500"
        >
          Upload image
        </button>
        <input
          ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ''; }}
        />
        <span className="min-w-0 flex-1 truncate text-zinc-500">
          {fileName}{size ? ` · ${size}` : ''} · or drop an image on the preview
        </span>
        <button
          type="button"
          onClick={() => setShowOriginal((v) => !v)}
          className={`rounded-md border px-2.5 py-1.5 ${showOriginal ? 'border-emerald-500 text-emerald-300' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'}`}
        >
          {showOriginal ? 'Showing original' : 'Show original'}
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="text-xs font-medium text-zinc-300">Key colour</span>
          <span className="mt-1.5 flex items-center gap-2">
            <input
              type="color" value={keyColor}
              onChange={(e) => setKeyColor(e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
            />
            <span className="font-mono text-xs uppercase text-zinc-400">{keyColor}</span>
          </span>
        </label>
        <button
          type="button"
          onClick={() => { setPickMode((v) => !v); if (!pickMode) setShowOriginal(true); }}
          className={`rounded-md border px-2.5 py-2 text-xs ${pickMode ? 'border-emerald-500 text-emerald-300' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'}`}
        >
          {pickMode ? 'Cancel pick' : 'Pick from image'}
        </button>
        <div className="flex gap-1.5 pb-0.5">
          {['#00b140', '#00ff00', '#0047bb', '#0000ff'].map((c) => (
            <button
              key={c} type="button" title={c} aria-label={`Key colour ${c}`}
              onClick={() => setKeyColor(c)}
              className={`h-6 w-6 rounded-full border-2 ${keyColor === c ? 'border-white' : 'border-zinc-700'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {slider('Tolerance', tolerance, setTolerance, 'How close a pixel must be to the key colour to be removed. Raise for uneven screens, lower to protect the subject.')}
        {slider('Spill suppression', spill, setSpill, 'Removes key-colour fringe bleeding onto edges, hair and shoulders.')}
        {slider('Feather', feather, setFeather, 'Softens the alpha edge so the cut-out blends over a new background.')}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
        <button
          type="button"
          onClick={() => onAdd?.(`Keylight: ${fileName} (key ${keyColor}, tolerance ${tolerance}, spill ${spill})`)}
          className="flex-1 rounded-md bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-white"
        >
          Add keyed clip to timeline
        </button>
        <button
          type="button" onClick={download}
          className="rounded-md border border-zinc-700 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-500"
        >
          Download transparent PNG
        </button>
        <button
          type="button"
          onClick={() => { setTolerance(32); setSpill(55); setFeather(18); }}
          className="rounded-md border border-zinc-800 px-3 py-2 text-xs text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
