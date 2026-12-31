/**
 * autoAsr — Auto button: TinyASR Bangla pack browser WASM-e chole,
 * audio theke word + timestamp ber kore. Gemini chat-e jawa lage na.
 *
 * Engine/model: dkaraush/tinyasr (TelegramMessenger/TinyASR),
 * Apache-2.0. bn pack 34.2MiB FLEURS WER 14.4%. Model R2 atlas-stock
 * theke first time download hoy, Cache API-te theke jay (porer bar
 * download nai). Whisper Bangla WER 73-77% bole oi route bad.
 * Worker code upstream web demo-r file-mode ongsho theke adapt kora.
 */
import type { TimedCutWord } from './cutJson';

export const TINYASR_BASE =
  'https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev/tinyasr/';
export const TINYASR_MODEL_MB = 36;

export interface AutoProgress {
  phase: 'download' | 'load' | 'transcribe';
  /** 0..1 */
  pct: number;
  label: string;
}

const WORKER_SRC = `
let ex = null, MEM = null;
const mem = () => new Uint8Array(MEM.buffer);
const str = (p) => { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
function put(b) { const p = ex.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm),
        { env: { now: () => performance.now() / 1000 } }).exports;
      MEM = ex.memory;
      const a = put(new Uint8Array(m.model)), v = put(new Uint8Array(m.vad));
      const err = ex.tinyasr_alloc(256);
      const M = ex.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
      const e = str(err);
      ex.tinyasr_dealloc(a[0], a[1]); ex.tinyasr_dealloc(v[0], v[1]);
      ex.tinyasr_dealloc(err, 256);
      if (!M) throw new Error(e || 'model load hoyni');
      self.__M = M;
      postMessage({ type: 'ready' });
    } else if (m.type === 'file') {
      const lang = put(new TextEncoder().encode('bn\\0'));
      const err = ex.tinyasr_alloc(512); mem()[err] = 0;
      const f = ex.tinyasr_file_new(self.__M, lang[0], 1, err, 512);
      const e = str(err);
      ex.tinyasr_dealloc(lang[0], lang[1]); ex.tinyasr_dealloc(err, 512);
      if (!f) throw new Error(e || 'recognition shuru hoyni');
      const x = m.x, totalSec = x.length / 16000, words = [];
      const drain = () => {
        for (let r; (r = ex.tinyasr_file_next(f));) words.push(...JSON.parse(str(r)));
        postMessage({ type: 'progress',
          pct: totalSec > 0 ? Math.min(1, ex.tinyasr_file_position(f) / totalSec) : 1 });
      };
      for (let off = 0; off < x.length; off += 80000) {
        postMessage({ type: 'progress', pct: Math.min(0.99, off / x.length) });
        const ch = x.subarray(off, Math.min(off + 80000, x.length));
        const p = ex.tinyasr_alloc(ch.length * 4);
        new Float32Array(MEM.buffer, p, ch.length).set(ch);
        ex.tinyasr_file_push(f, p, ch.length);
        ex.tinyasr_dealloc(p, ch.length * 4);
        drain();
      }
      ex.tinyasr_file_finish(f);
      drain();
      ex.tinyasr_file_free(f);
      postMessage({ type: 'done', words });
    }
  } catch (err) {
    postMessage({ type: 'error', text: String((err && err.message) || err) });
  }
};
`;

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** Cache API theke, na thakle download (progress shoho) + cache. */
async function fetchCached(
  url: string,
  onBytes?: (got: number, total: number) => void,
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try { cache = await caches.open('atlas-tinyasr-v1'); } catch { /* private mode */ }
  if (cache) {
    const hit = await cache.match(url).catch(() => undefined);
    if (hit) return hit.arrayBuffer();
  }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`Model download hoyni (${r.status})`);
  const total = Number(r.headers.get('content-length')) || 0;
  const rd = r.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); got += value.length;
    onBytes?.(got, total);
  }
  const buf = await new Blob(parts as BlobPart[]).arrayBuffer();
  if (cache) {
    try {
      await cache.put(url, new Response(buf.slice(0), {
        headers: { 'Content-Type': 'application/octet-stream' },
      }));
    } catch { /* quota — download abar hobe, kaj atkabe na */ }
  }
  return buf;
}

let workerPromise: Promise<Worker> | null = null;

async function getWorker(
  onProgress: (p: AutoProgress) => void,
): Promise<Worker> {
  if (workerPromise) return workerPromise;
  workerPromise = (async () => {
    const modelTotal = 35834382 + 1936861;
    let modelGot = 0;
    const onBytes = (got: number) => {
      onProgress({
        phase: 'download',
        pct: Math.min(1, (modelGot + got) / modelTotal),
        label: `Bangla model download hocche ${((modelGot + got) / 1048576).toFixed(0)}/${(modelTotal / 1048576).toFixed(0)} MB (ekbar-i, pore cache theke)`,
      });
    };
    const [wasmBuf, modelGz, vadGz] = await Promise.all([
      (async () => {
        const relaxed = await fetchCached(TINYASR_BASE + 'tinyasr-relaxed.wasm')
          .catch(() => null);
        if (relaxed && WebAssembly.validate(relaxed)) return relaxed;
        return fetchCached(TINYASR_BASE + 'tinyasr.wasm');
      })(),
      fetchCached(TINYASR_BASE + 'bn.tzf.gz', onBytes)
        .then((b) => { modelGot += b.byteLength; return b; }),
      fetchCached(TINYASR_BASE + 'silero_vad.onnx.gz'),
    ]);
    onProgress({ phase: 'load', pct: 1, label: 'Model load hocche...' });
    const [model, vad] = await Promise.all([gunzip(modelGz), gunzip(vadGz)]);
    const src = URL.createObjectURL(
      new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const w = new Worker(src);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Model load timeout')), 120000);
      w.onmessage = (ev) => {
        if (ev.data?.type === 'ready') { clearTimeout(timer); resolve(); }
        else if (ev.data?.type === 'error') {
          clearTimeout(timer); reject(new Error(ev.data.text));
        }
      };
      w.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message)); };
      w.postMessage({ type: 'init', wasm: wasmBuf, model, vad },
        [wasmBuf, model, vad]);
    });
    URL.revokeObjectURL(src);
    return w;
  })();
  workerPromise.catch(() => { workerPromise = null; });
  return workerPromise;
}

/** TinyASR raw word -> TimedCutWord (punctuation-only bad, time fix). */
export function cleanAsrWords(
  raw: { text: string; start: number; end: number }[],
  duration: number,
): TimedCutWord[] {
  const out: TimedCutWord[] = [];
  for (const w of raw) {
    const word = String(w.text || '').trim();
    if (!word || /^[।.,!?;:'"()\-–—]+$/.test(word)) continue;
    const start = Math.max(0, Math.min(duration, Number(w.start) || 0));
    let end = Math.max(start + 0.05, Number(w.end) || start + 0.2);
    end = Math.min(duration || end, end);
    out.push({ n: out.length, word, start, end: Math.max(start + 0.03, end) });
  }
  return out;
}

/**
 * 16kHz mono samples theke Bangla word + timestamp.
 * Phone-ei chole (WASM), server/Gemini lage na.
 */
export async function transcribeBangla(
  samples: Float32Array,
  duration: number,
  onProgressRaw: (p: AutoProgress) => void,
): Promise<TimedCutWord[]> {
  // Progress throttle: ghono React render CPU kheye worker slow kore
  let lastPct = -1; let lastPhase = '';
  const onProgress = (p: AutoProgress) => {
    if (p.phase === lastPhase && Math.abs(p.pct - lastPct) < 0.05 && p.pct < 1) return;
    lastPct = p.pct; lastPhase = p.phase;
    onProgressRaw(p);
  };
  const w = await getWorker(onProgress);
  onProgress({ phase: 'transcribe', pct: 0, label: 'Kotha shune word ber hocche...' });
  const copy = samples.slice();
  const raw = await new Promise<{ text: string; start: number; end: number }[]>(
    (resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Auto transcription timeout — Gemini route try korun')),
        Math.max(180000, duration * 4000));
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m?.type === 'progress') {
          onProgress({
            phase: 'transcribe', pct: m.pct,
            label: `Kotha shune word ber hocche ${Math.round(m.pct * 100)}%`,
          });
        } else if (m?.type === 'done') {
          clearTimeout(timer); resolve(m.words || []);
        } else if (m?.type === 'error') {
          clearTimeout(timer); reject(new Error(m.text));
        }
      };
      w.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message)); };
      w.postMessage({ type: 'file', x: copy }, [copy.buffer]);
    });
  const words = cleanAsrWords(raw, duration);
  if (!words.length) {
    throw new Error('Kotha bujha jayni — Gemini route diye try korun');
  }
  return words;
}
